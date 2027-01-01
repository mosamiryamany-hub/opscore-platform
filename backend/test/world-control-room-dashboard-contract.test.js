'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'web/world-control-room.html'), 'utf8');
const client = fs.readFileSync(path.join(root, 'web/world-control-room.js'), 'utf8');
const server = fs.readFileSync(path.join(root, 'src/server.js'), 'utf8');
const store = fs.readFileSync(path.join(root, 'src/field-value-extensions.js'), 'utf8');
const signedPolicy = require('../src/signed-tenant-context-policy');
test('World Command Room KPI reads the registered tenant-scoped live field snapshot', () => {
  assert.ok(server.includes("url.pathname==='/api/v1/field/live-snapshot'"), 'missing registered live snapshot route');
  assert.ok(server.includes('store.liveFieldOperationsSnapshot(c)'), 'route must call the tenant-scoped store snapshot');
  assert.ok(store.includes('p.liveFieldOperationsSnapshot'), 'snapshot source must exist');
  assert.ok(store.includes("SELECT COUNT(*) AS count FROM work_orders WHERE organization_id=? AND status NOT IN ('completed','cancelled')"));
  assert.ok(store.includes('openWorkOrders:Number(openWorkOrderCount?.count||0)'));
  assert.ok(client.includes("readJson('/api/v1/field/live-snapshot')"), 'dashboard must read the canonical snapshot');
  assert.match(client, /snapshot\?\.openWorkOrders/);
  assert.match(client, /snapshot\?\.dynamicHazardEvents/);
  const refreshStart = client.indexOf('async function refresh()');
  const refreshEnd = client.indexOf('\n\n  const trackingState', refreshStart);
  assert.ok(refreshEnd > refreshStart, 'refresh() block boundary must be found');
  const refreshBlock = client.slice(refreshStart, refreshEnd);
  assert.equal(refreshBlock.includes('/api/v1/dispatcher-map'), false);
  assert.equal(refreshBlock.includes('/api/v1/work-orders?limit=100'), false);
  assert.equal(refreshBlock.includes('/api/v1/escalations'), false);
});
test('World Command Room distinguishes persisted map points from continuous GPS tracking', () => {
  assert.match(client, /Array\.isArray\(map\?\.points\)/);
  assert.match(client, /map\?\.pointCount/);
  assert.match(store, /continuousTracking:false,deliveryTracking:false,fleetTelemetry:false/);
  assert.match(client, /لا يتم الادعاء بوجود بث GPS مستمر/);
  assert.match(html, /id="liveTechnicians"/);
  assert.match(html, /id="liveWorkOrders"/);
  assert.match(html, /id="liveHazards"/);
  assert.match(html, /Stored technician location points/);
  assert.match(html, /Open work orders/);
  assert.match(html, /hazard events and geographic constraints/);
});
test('World Command Room describes GPS as opt-in/manual and does not claim a continuous stream', () => {
  assert.match(client, /لا يتم الادعاء بوجود بث GPS مستمر/);
  assert.match(client, /لا يتم عرض بيانات بديلة أو افتراض وجود تتبع حي/);
});

test('World Command Room exposes advisory dispatch planning without automatic assignment', () => {
  assert.ok(server.includes("url.searchParams.get('plan') === 'true'"), 'missing advisory dispatch mode on existing candidate route');
  assert.equal(signedPolicy.signedWorkOrdersReadEnabled({ method: 'GET', url: '/api/v1/work-orders/wo-a/dispatch-candidates?plan=true' }, { VERCEL_ENV: 'preview', OPSC_SIGNED_TENANT_CONTEXT_WORK_ORDERS_ENABLED: 'true' }), true, 'advisory plan must remain on an approved signed-read route');
  assert.ok(server.includes("require('./autonomous-field-dispatch').buildFieldDispatchPlan"), 'route must call the existing dispatch planner');
  assert.ok(html.includes('id="fieldDispatchPlanForm"'));
  assert.ok(client.includes('/dispatch-candidates?plan=true'));
  assert.match(client, /لم يتغير أي تعيين/);
  const planner = fs.readFileSync(path.join(root, 'src/autonomous-field-dispatch.js'), 'utf8');
  assert.match(planner, /humanApprovalRequired:\s*true/);
  assert.match(planner, /automaticExecution:\s*false/);
});
