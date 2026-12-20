'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'web/world-control-room.html'), 'utf8');
const client = fs.readFileSync(path.join(root, 'web/world-control-room.js'), 'utf8');
const server = fs.readFileSync(path.join(root, 'src/server.js'), 'utf8');
test('World Command Room KPI sources are registered tenant-scoped APIs', () => {
  for (const route of ["url.pathname === '/api/v1/dispatcher-map'", "url.pathname === '/api/v1/work-orders'", "url.pathname === '/api/v1/escalations'"]) assert.ok(server.includes(route), 'missing registered route: ' + route);
  for (const route of ['/api/v1/dispatcher-map', '/api/v1/work-orders?limit=100', '/api/v1/escalations']) assert.ok(client.includes(route), 'dashboard does not read ' + route);
  assert.doesNotMatch(client, /\/api\/v1\/field\/live-snapshot/);
});
test('World Command Room counts persisted dispatcher points when API returns an array', () => {
  assert.match(client, /Array\.isArray\(data\) \? data\.length/);
  assert.match(html, /id="liveTechnicians"/);
  assert.match(html, /id="liveWorkOrders"/);
  assert.match(html, /id="liveHazards"/);
});
test('World Command Room never labels persisted check-ins as continuous GPS tracking', () => {
  assert.match(client, /ليست تتبعًا مستمرًا/);
  assert.match(client, /لن يُرسل الموقع إلا عند ضغطك/);
  assert.match(client, /sourceProvenance|browser_geolocation_unverified/);
});
