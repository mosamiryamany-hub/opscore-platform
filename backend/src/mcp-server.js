'use strict';

/** Per-tenant sliding window rate limit for MCP tool calls (in-process). */
const __mcpWindows = new Map();
function enforceMcpRateLimit(tenantKey, limit = 60, windowMs = 60_000) {
  const key = String(tenantKey || 'unknown');
  const now = Date.now();
  let w = __mcpWindows.get(key);
  if (!w || now - w.start >= windowMs) w = { start: now, count: 0 };
  w.count += 1;
  __mcpWindows.set(key, w);
  if (w.count > limit) {
    const err = new Error('MCP_RATE_LIMIT_EXCEEDED');
    err.code = 'MCP_RATE_LIMIT_EXCEEDED';
    err.retryAfterMs = windowMs - (now - w.start);
    throw err;
  }
  return { remaining: Math.max(0, limit - w.count), limit };
}


const SERVER_INFO = Object.freeze({ name: 'opscore-enterprise-mcp', version: '1.0.0' });
const PROTOCOL_VERSION = '2025-03-26';
const MAX_LIMIT = 100;

const TOOLS = Object.freeze([
  { name: 'list_work_orders', description: 'List work orders visible to the authenticated tenant. Read-only.', inputSchema: { type: 'object', additionalProperties: false, properties: { limit: { type: 'integer', minimum: 1, maximum: MAX_LIMIT }, status: { type: 'string', maxLength: 40 }, priority: { type: 'string', maxLength: 40 } } } },
  { name: 'get_work_order', description: 'Read one work order within the authenticated tenant. Read-only.', inputSchema: { type: 'object', additionalProperties: false, properties: { workOrderId: { type: 'string', minLength: 1, maxLength: 128 } }, required: ['workOrderId'] } },
  { name: 'dispatch_candidates', description: 'Get existing tenant-scoped dispatch candidates for a work order. Does not assign or notify anyone.', inputSchema: { type: 'object', additionalProperties: false, properties: { workOrderId: { type: 'string', minLength: 1, maxLength: 128 } }, required: ['workOrderId'] } },
  { name: 'build_field_dispatch_plan', description: 'Compose a tenant-scoped field dispatch recommendation from existing skill, appointment, distance and recorded parts evidence. No assignment, route execution or notification occurs.', inputSchema: { type: 'object', additionalProperties: false, properties: { workOrderId: { type: 'string', minLength: 1, maxLength: 128 } }, required: ['workOrderId'] } },
  { name: 'asset_health', description: 'Read deterministic asset health from tenant-scoped operational history.', inputSchema: { type: 'object', additionalProperties: false, properties: { assetId: { type: 'string', minLength: 1, maxLength: 128 } }, required: ['assetId'] } },
  { name: 'get_digital_twin_overview', description: 'Read the authenticated tenant digital-twin operational overview without persisting a new snapshot.', inputSchema: { type: 'object', additionalProperties: false, properties: {} } },
  { name: 'verify_digital_twin_chain', description: 'Verify the authenticated tenant digital-twin snapshot hash chain. Read-only.', inputSchema: { type: 'object', additionalProperties: false, properties: {} } },
  { name: 'list_invoices', description: 'List tenant invoices. Requires admin scope because invoice data is financially sensitive.', inputSchema: { type: 'object', additionalProperties: false, properties: { status: { type: 'string', enum: ['draft', 'issued', 'partially_paid', 'paid', 'void', 'overdue'] } } } },
  { name: 'get_billing_status', description: 'Read the tenant subscription and billing configuration. Requires admin scope.', inputSchema: { type: 'object', additionalProperties: false, properties: {} } },
  { name: 'get_gis_dispatch_map', description: 'Read the tenant dispatcher map from persisted field check-ins. Manager/owner/admin role is required by the existing store method.', inputSchema: { type: 'object', additionalProperties: false, properties: {} } },
  { name: 'list_geofences', description: 'List geofences belonging to the authenticated tenant. Read-only.', inputSchema: { type: 'object', additionalProperties: false, properties: {} } },
  { name: 'list_contact_center_handoffs', description: 'Read a bounded tenant-scoped contact-center handoff queue. Returns operational metadata only; it never exposes transcript text or customer profile data.', inputSchema: { type: 'object', additionalProperties: false, properties: { status: { type: 'string', enum: ['open', 'all'] }, limit: { type: 'integer', minimum: 1, maximum: MAX_LIMIT } } } },
  { name: 'predictive_maintenance_assessment', description: 'Return an explainable 180-day asset-history assessment. It is not a calibrated failure model and does not create maintenance tickets.', inputSchema: { type: 'object', additionalProperties: false, properties: { assetId: { type: 'string', minLength: 1, maxLength: 128 } }, required: ['assetId'] } },
  { name: 'generate_autopilot_proposals', description: 'Generate explainable operational proposals for the authenticated tenant. Proposals require human approval; this tool never executes mutations.', inputSchema: { type: 'object', additionalProperties: false, properties: { incidentRef: { type: 'string', maxLength: 120 } } } }
]);

function rpcError(id, code, message) {
  return { jsonrpc: '2.0', id: id ?? null, error: { code, message } };
}
function rpcResult(id, result) { return { jsonrpc: '2.0', id, result }; }
function object(value) { return value && typeof value === 'object' && !Array.isArray(value); }
function boundedLimit(value, fallback = 25) {
  const n = value === undefined ? fallback : Number(value);
  if (!Number.isInteger(n) || n < 1 || n > MAX_LIMIT) throw new Error('INVALID_LIMIT');
  return n;
}
function validateArguments(name, args) {
  const allowed = {
    list_work_orders: ['limit', 'status', 'priority'],
    get_work_order: ['workOrderId'],
    dispatch_candidates: ['workOrderId'],
    build_field_dispatch_plan: ['workOrderId'],
    asset_health: ['assetId'],
    get_digital_twin_overview: [],
    verify_digital_twin_chain: [],
    list_invoices: ['status'],
    get_billing_status: [],
    get_gis_dispatch_map: [],
    list_geofences: [],
    list_contact_center_handoffs: ['status', 'limit'],
    predictive_maintenance_assessment: ['assetId'],
    generate_autopilot_proposals: ['incidentRef']
  }[name];
  if (!allowed || Object.keys(args).some(key => !allowed.includes(key))) throw new Error('INVALID_TOOL_ARGUMENTS');
  for (const key of ['workOrderId', 'assetId']) {
    if (key in args && (typeof args[key] !== 'string' || !args[key].trim() || args[key].length > 128)) throw new Error('INVALID_TOOL_ARGUMENTS');
  }
  if ('incidentRef' in args && (typeof args.incidentRef !== 'string' || args.incidentRef.length > 120)) throw new Error('INVALID_TOOL_ARGUMENTS');
  for (const key of ['status', 'priority']) {
    if (key in args && (typeof args[key] !== 'string' || args[key].length > 40)) throw new Error('INVALID_TOOL_ARGUMENTS');
  }
  if ('limit' in args) boundedLimit(args.limit);
  if (name === 'list_invoices' && args.status !== undefined && !['draft', 'issued', 'partially_paid', 'paid', 'void', 'overdue'].includes(args.status)) throw new Error('INVALID_TOOL_ARGUMENTS');
  if (name === 'list_contact_center_handoffs' && args.status !== undefined && !['open', 'all'].includes(args.status)) throw new Error('INVALID_TOOL_ARGUMENTS');
  if (['get_work_order', 'dispatch_candidates'].includes(name) && (typeof args.workOrderId !== 'string' || !args.workOrderId.trim())) throw new Error('INVALID_TOOL_ARGUMENTS');
  if (['asset_health', 'predictive_maintenance_assessment'].includes(name) && (typeof args.assetId !== 'string' || !args.assetId.trim())) throw new Error('INVALID_TOOL_ARGUMENTS');
}
function toolResult(value) {
  return { content: [{ type: 'text', text: JSON.stringify(value) }], structuredContent: value, isError: false };
}

async function handleMcpMessage(store, ctx, message, authorize, options = {}) {
  const id = object(message) ? message.id : null;
  if (!object(message) || message.jsonrpc !== '2.0' || typeof message.method !== 'string') {
    return rpcError(id, -32600, 'Invalid Request');
  }
  const params = object(message.params) ? message.params : {};
  if (!Object.hasOwn(message, 'id') && !message.method.startsWith('notifications/')) return null;
  if (message.method === 'notifications/initialized' || message.method === 'notifications/cancelled') return null;
  if (message.method === 'ping') return rpcResult(id, {});
  if (message.method === 'initialize') {
    const requested = String(params.protocolVersion || PROTOCOL_VERSION);
    return rpcResult(id, {
      protocolVersion: requested === PROTOCOL_VERSION ? requested : PROTOCOL_VERSION,
      capabilities: { tools: { listChanged: false } },
      serverInfo: SERVER_INFO,
      instructions: 'OpsCore tools are tenant-scoped and governed by the caller session. Mutating operational actions are not exposed; proposal generation always requires human approval.'
    });
  }
  if (message.method === 'tools/list') {
    authorize('read');
    return rpcResult(id, { tools: TOOLS });
  }
  if (message.method !== 'tools/call') return rpcError(id, -32601, 'Method not found');
  const name = String(params.name || '');
  const args = params.arguments === undefined ? {} : params.arguments;
  if (!object(args)) return rpcError(id, -32602, 'Invalid params');
  const definition = TOOLS.find(tool => tool.name === name);
  if (!definition) return rpcError(id, -32602, 'Unknown tool');
  try {
    validateArguments(name, args);
    let value;
    switch (name) {
      case 'list_work_orders': {
        authorize('read');
        const filters = { limit: boundedLimit(args.limit), status: args.status, priority: args.priority };
        value = store.listWorkOrders(ctx, filters);
        break;
      }
      case 'get_work_order':
        authorize('read');
        value = store.getWorkOrder(ctx, String(args.workOrderId || ''));
        break;
      case 'dispatch_candidates':
        authorize('read');
        value = store.dispatchCandidates(ctx, String(args.workOrderId || ''));
        break;
      case 'build_field_dispatch_plan':
        authorize('read');
        value = require('./autonomous-field-dispatch').buildFieldDispatchPlan(store, ctx, args.workOrderId);
        break;
      case 'get_digital_twin_overview':
        authorize('read');
        value = store.platformTwin(ctx, { persist: false });
        break;
      case 'verify_digital_twin_chain':
        authorize('read');
        value = store.verifyPlatformTwinChain(ctx);
        break;
      case 'list_invoices':
        authorize('admin');
        value = store.listInvoices(ctx, args.status || null).slice(0, 100);
        break;
      case 'get_billing_status':
        authorize('admin');
        value = store.stripeBilling(ctx);
        break;
      case 'get_gis_dispatch_map':
        authorize('read');
        value = store.dispatcherMap(ctx);
        break;
      case 'list_geofences':
        authorize('read');
        value = store.listGeofences(ctx);
        break;
      case 'list_contact_center_handoffs': {
        authorize('read');
        const db = options.db || store.db;
        if (!db) throw new Error('CONTACT_CENTER_DATABASE_REQUIRED');
        const contactCenter = options.contactCenter || require('./ai-contact-center');
        const rows = contactCenter.listHandoffs(db, ctx, {
          status: args.status || 'open',
          limit: boundedLimit(args.limit, 50)
        });
        value = {
          schemaVersion: 'opscore.mcp.contact-center-handoffs.v1',
          items: rows.map(row => ({
            id: row.id,
            conversationId: row.conversationId,
            reasonCode: row.reasonCode,
            priority: row.priority,
            status: row.status,
            assignedTo: row.assignedTo || null,
            createdAt: row.createdAt,
            claimedAt: row.claimedAt || null,
            channel: row.channel,
            languageCode: row.languageCode,
            firstHumanResponseAt: row.firstHumanResponseAt || null,
            firstResponseSla: row.firstResponseSla
          }))
        };
        break;
      }
      case 'asset_health':
        authorize('read');
        value = store.evaluateAssetHealth(ctx, String(args.assetId || ''));
        break;
      case 'predictive_maintenance_assessment':
        authorize('read');
        value = await require('./predictive-maintenance').buildPredictiveMaintenanceAssessment(store, ctx, args.assetId, options);
        break;
      case 'generate_autopilot_proposals':
        authorize('write');
        if (typeof store.generateAutopilotProposals !== 'function') throw new Error('AUTOPILOT_NOT_AVAILABLE');
        value = store.generateAutopilotProposals(ctx, { incidentRef: args.incidentRef });
        break;
      default:
        return rpcError(id, -32602, 'Unknown tool');
    }
    return rpcResult(id, toolResult(value));
  } catch (error) {
    const code = String(error?.code || error?.message || 'TOOL_EXECUTION_FAILED').slice(0, 100);
    return rpcResult(id, { content: [{ type: 'text', text: JSON.stringify({ error: code }) }], isError: true });
  }
}

module.exports = { enforceMcpRateLimit,  SERVER_INFO, PROTOCOL_VERSION, TOOLS, handleMcpMessage };
