'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { handleMcpMessage, TOOLS, PROTOCOL_VERSION } = require('../src/mcp-server');

function fixture() {
  const calls = [];
  const tenant = { organizationId: 'tenant-a', userId: 'user-a', role: 'admin' };
  const store = {
    listWorkOrders(ctx, filters) { calls.push(['listWorkOrders', ctx.organizationId, filters]); return [{ id: 'wo-a' }]; },
    getWorkOrder(ctx, id) { calls.push(['getWorkOrder', ctx.organizationId, id]); return { id, organizationId: ctx.organizationId, status: 'open', assigned_to: null }; },
    dispatchCandidates(ctx, id) { calls.push(['dispatchCandidates', ctx.organizationId, id]); return [{ user_id: 'tech-a', skills: [{ skill: 'hvac' }], distanceKm: 4.2, activeAppointments: 1 }]; },
    listWorkOrderParts(ctx, id) { calls.push(['listWorkOrderParts', ctx.organizationId, id]); return [{ status: 'reserved' }]; },
    evaluateAssetHealth(ctx, id) { calls.push(['evaluateAssetHealth', ctx.organizationId, id]); return { status: 'unknown', assetId: id }; },
    getAssetIntelligence(ctx, id) { calls.push(['getAssetIntelligence', ctx.organizationId, id]); return { asset: { id, asset_type: 'pump' }, events: [] }; },
    platformTwin(ctx, opts) { calls.push(['platformTwin', ctx.organizationId, opts]); return { schemaVersion: 'opscore.operational-twin.v2', counts: {} }; },
    verifyPlatformTwinChain(ctx) { calls.push(['verifyPlatformTwinChain', ctx.organizationId]); return { valid: true, count: 2 }; },
    listInvoices(ctx, status) { calls.push(['listInvoices', ctx.organizationId, status]); return [{ id: 'inv-a' }]; },
    stripeBilling(ctx) { calls.push(['stripeBilling', ctx.organizationId]); return { status: 'active' }; },
    dispatcherMap(ctx) { calls.push(['dispatcherMap', ctx.organizationId]); return { points: [] }; },
    listGeofences(ctx) { calls.push(['listGeofences', ctx.organizationId]); return [{ id: 'geo-a' }]; },
    generateAutopilotProposals(ctx, input) { calls.push(['generateAutopilotProposals', ctx.organizationId, input]); return { automaticExecution: false, approvalRequired: true, proposals: [] }; }
  };
  const authorized = [];
  return { calls, tenant, store, authorized, authorize: scope => { authorized.push(scope); } };
}

test('MCP initialize negotiates protocol and advertises only governed tools', async () => {
  const f = fixture();
  const out = await handleMcpMessage(f.store, f.tenant, { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: PROTOCOL_VERSION } }, f.authorize);
  assert.equal(out.result.protocolVersion, PROTOCOL_VERSION);
  assert.equal(out.result.capabilities.tools.listChanged, false);
  assert.equal(out.result.serverInfo.name, 'opscore-enterprise-mcp');
  assert.equal(TOOLS.some(x => /delete|payment|execute|send_notification/i.test(x.name)), false);
});

test('tools/list requires read scope and exposes schemas', async () => {
  const f = fixture();
  const out = await handleMcpMessage(f.store, f.tenant, { jsonrpc: '2.0', id: 2, method: 'tools/list' }, f.authorize);
  assert.equal(out.result.tools.length, 14);
  assert.deepEqual(f.authorized, ['read']);
});

test('work order tools pass authenticated tenant context into existing store methods', async () => {
  const f = fixture();
  const out = await handleMcpMessage(f.store, f.tenant, { jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'get_work_order', arguments: { workOrderId: 'wo-a' } } }, f.authorize);
  assert.equal(out.result.structuredContent.organizationId, 'tenant-a');
  assert.deepEqual(f.calls[0], ['getWorkOrder', 'tenant-a', 'wo-a']);
  assert.deepEqual(f.authorized, ['read']);
});

test('dispatch MCP tool is advisory and cannot mutate assignment', async () => {
  const f = fixture();
  const out = await handleMcpMessage(f.store, f.tenant, { jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'build_field_dispatch_plan', arguments: { workOrderId: 'wo-a' } } }, f.authorize);
  assert.equal(out.result.structuredContent.recommendedCandidate.technicianId, 'tech-a');
  assert.equal(out.result.structuredContent.governance.automaticExecution, false);
  assert.deepEqual(f.calls.map(x => x[0]), ['getWorkOrder', 'dispatchCandidates', 'listWorkOrderParts']);
});

test('autopilot proposal generation requires write scope and remains approval-gated', async () => {
  const f = fixture();
  const out = await handleMcpMessage(f.store, f.tenant, { jsonrpc: '2.0', id: 5, method: 'tools/call', params: { name: 'generate_autopilot_proposals', arguments: {} } }, f.authorize);
  assert.equal(out.result.structuredContent.automaticExecution, false);
  assert.equal(out.result.structuredContent.approvalRequired, true);
  assert.deepEqual(f.authorized, ['write']);
});

test('invalid, unknown and cross-schema tool arguments fail closed', async () => {
  const f = fixture();
  const unknown = await handleMcpMessage(f.store, f.tenant, { jsonrpc: '2.0', id: 6, method: 'tools/call', params: { name: 'run_shell', arguments: {} } }, f.authorize);
  assert.equal(unknown.error.code, -32602);
  const invalid = await handleMcpMessage(f.store, f.tenant, { jsonrpc: '2.0', id: 7, method: 'tools/call', params: { name: 'get_work_order', arguments: { workOrderId: 'wo-a', organizationId: 'tenant-b' } } }, f.authorize);
  assert.equal(invalid.result.isError, true);
  assert.equal(f.calls.length, 0);
  const malformed = await handleMcpMessage(f.store, f.tenant, { jsonrpc: '1.0', id: 8, method: 'tools/list' }, f.authorize);
  assert.equal(malformed.error.code, -32600);
});

test('unknown methods return JSON-RPC method-not-found and notifications have no response', async () => {
  const f = fixture();
  const missing = await handleMcpMessage(f.store, f.tenant, { jsonrpc: '2.0', id: 9, method: 'resources/list' }, f.authorize);
  assert.equal(missing.error.code, -32601);
  const notification = await handleMcpMessage(f.store, f.tenant, { jsonrpc: '2.0', method: 'notifications/initialized' }, f.authorize);
  assert.equal(notification, null);
});


test('field dispatch plan composes existing tenant evidence without dispatch side effects', async () => {
  const f = fixture();
  const out = await handleMcpMessage(f.store, f.tenant, { jsonrpc: '2.0', id: 41, method: 'tools/call', params: { name: 'build_field_dispatch_plan', arguments: { workOrderId: 'wo-a' } } }, f.authorize);
  const plan = out.result.structuredContent;
  assert.equal(plan.status, 'CANDIDATES_AVAILABLE');
  assert.equal(plan.recommendedCandidate.technicianId, 'tech-a');
  assert.equal(plan.inventoryReadiness.technicianFieldStock, 'NOT_LINKED_TO_TECHNICIAN_IDENTITY');
  assert.equal(plan.governance.automaticExecution, false);
  assert.equal(plan.governance.appointmentChanged, false);
  assert.equal(plan.governance.externalNotificationSent, false);
  assert.deepEqual(f.calls.map(x => x[0]), ['getWorkOrder', 'dispatchCandidates', 'listWorkOrderParts']);
});


test('predictive maintenance MCP tool uses optional tenant-scoped knowledge retrieval without claiming a trained model', async () => {
  const f = fixture();
  const out = await handleMcpMessage(f.store, f.tenant, { jsonrpc: '2.0', id: 42, method: 'tools/call', params: { name: 'predictive_maintenance_assessment', arguments: { assetId: 'asset-a' } } }, f.authorize, {
    searchKnowledge: async query => ({ items: [{ source_type: 'procedure', source_id: 'proc-a', similarity: 0.91, content_sha256: 'a'.repeat(64), content: 'Inspect pump seal and bearing.' }] })
  });
  assert.equal(out.result.structuredContent.status, 'UNKNOWN');
  assert.equal(out.result.structuredContent.retrieval.mode, 'tenant_scoped_pgvector_retrieval');
  assert.equal(out.result.structuredContent.retrieval.items[0].sourceId, 'proc-a');
  assert.equal(out.result.structuredContent.governance.predictiveModelClaimed, false);
  assert.equal(out.result.structuredContent.governance.ticketCreated, false);
  assert.deepEqual(f.calls[0], ['getAssetIntelligence', 'tenant-a', 'asset-a']);
});

test('JSON-RPC notifications cannot trigger operational proposal creation', async () => {
  const f = fixture();
  const out = await handleMcpMessage(f.store, f.tenant, { jsonrpc: '2.0', method: 'tools/call', params: { name: 'generate_autopilot_proposals', arguments: {} } }, f.authorize);
  assert.equal(out, null);
  assert.equal(f.calls.length, 0);
  assert.deepEqual(f.authorized, []);
});

test('MCP exposes digital twin, billing and GIS through existing tenant-scoped services', async () => {
  const f = fixture();
  const twin = await handleMcpMessage(f.store, f.tenant, { jsonrpc: '2.0', id: 51, method: 'tools/call', params: { name: 'get_digital_twin_overview', arguments: {} } }, f.authorize);
  assert.equal(twin.result.structuredContent.schemaVersion, 'opscore.operational-twin.v2');
  assert.deepEqual(f.calls[0], ['platformTwin', 'tenant-a', { persist: false }]);

  const chain = await handleMcpMessage(f.store, f.tenant, { jsonrpc: '2.0', id: 52, method: 'tools/call', params: { name: 'verify_digital_twin_chain', arguments: {} } }, f.authorize);
  assert.equal(chain.result.structuredContent.valid, true);
  assert.deepEqual(f.calls[1], ['verifyPlatformTwinChain', 'tenant-a']);

  const invoices = await handleMcpMessage(f.store, f.tenant, { jsonrpc: '2.0', id: 53, method: 'tools/call', params: { name: 'list_invoices', arguments: { status: 'paid' } } }, f.authorize);
  assert.equal(invoices.result.structuredContent[0].id, 'inv-a');
  assert.deepEqual(f.calls[2], ['listInvoices', 'tenant-a', 'paid']);

  const billing = await handleMcpMessage(f.store, f.tenant, { jsonrpc: '2.0', id: 54, method: 'tools/call', params: { name: 'get_billing_status', arguments: {} } }, f.authorize);
  assert.equal(billing.result.structuredContent.status, 'active');
  assert.deepEqual(f.calls[3], ['stripeBilling', 'tenant-a']);

  const map = await handleMcpMessage(f.store, f.tenant, { jsonrpc: '2.0', id: 55, method: 'tools/call', params: { name: 'get_gis_dispatch_map', arguments: {} } }, f.authorize);
  assert.deepEqual(map.result.structuredContent.points, []);
  assert.deepEqual(f.calls[4], ['dispatcherMap', 'tenant-a']);

  const gis = await handleMcpMessage(f.store, f.tenant, { jsonrpc: '2.0', id: 56, method: 'tools/call', params: { name: 'list_geofences', arguments: {} } }, f.authorize);
  assert.equal(gis.result.structuredContent[0].id, 'geo-a');
  assert.deepEqual(f.calls[5], ['listGeofences', 'tenant-a']);
  assert.deepEqual(f.authorized, ['read', 'read', 'admin', 'admin', 'read', 'read']);
});

test('MCP contact-center queue is tenant-scoped, bounded and excludes customer/transcript data', async () => {
  const f = fixture();
  let call;
  const contactCenter = {
    listHandoffs(db, ctx, filters) {
      call = { db, organizationId: ctx.organizationId, filters };
      return [{ id: 'handoff-a', conversationId: 'conversation-a', reasonCode: 'low_confidence', reasonDetail: 'private detail', priority: 'high', status: 'queued', assignedTo: null, createdAt: '2026-12-13T12:00:00.000Z', claimedAt: null, channel: 'web', languageCode: 'ar', customerId: 'customer-private', firstHumanResponseAt: null, firstResponseSla: { status: 'pending' }, transcript: 'must never be exposed' }];
    }
  };
  const db = { marker: 'tenant-db' };
  const out = await handleMcpMessage(f.store, f.tenant, { jsonrpc: '2.0', id: 57, method: 'tools/call', params: { name: 'list_contact_center_handoffs', arguments: { status: 'all', limit: 7 } } }, f.authorize, { db, contactCenter });
  assert.equal(out.result.structuredContent.schemaVersion, 'opscore.mcp.contact-center-handoffs.v1');
  assert.deepEqual(call, { db, organizationId: 'tenant-a', filters: { status: 'all', limit: 7 } });
  const item = out.result.structuredContent.items[0];
  assert.equal(item.id, 'handoff-a');
  assert.equal(item.reasonDetail, undefined);
  assert.equal(item.customerId, undefined);
  assert.equal(item.transcript, undefined);
  assert.deepEqual(f.authorized, ['read']);
});

test('MCP contact-center queue rejects unsupported filters before reading data', async () => {
  const f = fixture();
  let touched = false;
  const out = await handleMcpMessage(f.store, f.tenant, { jsonrpc: '2.0', id: 58, method: 'tools/call', params: { name: 'list_contact_center_handoffs', arguments: { status: 'deleted' } } }, f.authorize, { db: {}, contactCenter: { listHandoffs() { touched = true; return []; } } });
  assert.equal(out.result.isError, true);
  assert.equal(touched, false);
  assert.deepEqual(f.authorized, []);
});

test('MCP rejects unsupported invoice status before touching billing data', async () => {
  const f = fixture();
  const out = await handleMcpMessage(f.store, f.tenant, { jsonrpc: '2.0', id: 54, method: 'tools/call', params: { name: 'list_invoices', arguments: { status: 'refunded' } } }, f.authorize);
  assert.equal(out.result.isError, true);
  assert.equal(f.calls.length, 0);
});
