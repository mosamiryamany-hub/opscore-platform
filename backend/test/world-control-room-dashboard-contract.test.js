'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'web/world-control-room.html'), 'utf8');
const client = fs.readFileSync(path.join(root, 'web/world-control-room.js'), 'utf8');
const server = fs.readFileSync(path.join(root, 'src/server.js'), 'utf8');
test('World Command Room KPI reads the registered tenant-scoped live field snapshot', () => {
  assert.ok(server.includes("url.pathname==='/api/v1/field/live-snapshot'"), 'missing registered live snapshot route');
  assert.ok(server.includes('store.liveFieldOperationsSnapshot(c)'), 'route must call the tenant-scoped store snapshot');
  assert.ok(store.includes('p.liveFieldOperationsSnapshot'), 'snapshot source must exist');
  assert.ok(client.includes("readJson('/api/v1/field/live-snapshot')"), 'dashboard must read the canonical snapshot');
  assert.match(client, /snapshot\?\.openWorkOrders/);
  assert.match(client, /snapshot\?\.dynamicHazardEvents/);
  assert.doesNotMatch(client, /\/api\/v1\/dispatcher-map|\/api\/v1\/work-orders\?limit=100|\/api\/v1\/escalations/);
});
test('World Command Room distinguishes persisted map points from continuous GPS tracking', () => {
  assert.match(client, /Array\.isArray\(map\?\.points\)/);
  assert.match(store, /continuousTracking:false,deliveryTracking:false,fleetTelemetry:false/);
  assert.match(client, /لا يتم الادعاء بوجود بث GPS مستمر/);
  assert.match(html, /id="liveTechnicians"/);
  assert.match(html, /id="liveWorkOrders"/);
  assert.match(html, /id="liveHazards"/);
});
test('World Command Room never labels persisted check-ins as continuous GPS tracking', () => {
  assert.match(client, /ليست تتبعًا مستمرًا/);
  assert.match(client, /لن يُرسل الموقع إلا عند ضغطك/);
});
