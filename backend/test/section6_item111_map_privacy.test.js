'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('item111: map viewport writes privacy-safe audit metadata through the store', () => {
  const server = fs.readFileSync(path.join(__dirname, '../src/server.js'), 'utf8');
  const store = fs.readFileSync(path.join(__dirname, '../src/store.js'), 'utf8');
  assert.match(server, /\/api\/v1\/map\/viewport/);
  assert.match(server, /recordMapViewportAccess\(c, \{ limit: bounds\.limit \}\)/);
  assert.match(server, /runSignedWorkOrderWrite\(req, res, c, recordViewportAudit/);
  assert.doesNotMatch(server, /typeof store\.recordAudit/);
  const start = store.indexOf('  recordMapViewportAccess(ctx, { limit } = {}) {');
  const end = store.indexOf('\n  withCallerManagedTransaction(', start);
  assert.ok(start >= 0 && end > start, 'privacy-safe map audit writer must exist');
  const method = store.slice(start, end);
  assert.match(method, /action: 'map_viewport_access'/);
  assert.match(method, /resourceType: 'map_viewport'/);
  const metadataStart = method.indexOf('metadata:');
  const metadataEnd = method.indexOf('}', metadataStart);
  assert.ok(metadataStart >= 0 && metadataEnd > metadataStart);
  const metadata = method.slice(metadataStart, metadataEnd + 1);
  assert.match(metadata, /source: 'dispatcher_map'/);
  assert.match(metadata, /limit: safeLimit/);
  assert.doesNotMatch(metadata, /bounds|latitude|longitude|west|south|east|north/i,
    'raw viewport bounds and coordinates must never enter the audit payload');
});

test('item111: signed map viewport preserves private no-store cache headers', () => {
  const server = fs.readFileSync(path.join(__dirname, '../src/server.js'), 'utf8');
  const start = server.indexOf('function runSignedWorkOrdersRead(');
  const end = server.indexOf('\nfunction sendWorkOrderRead(', start);
  assert.ok(start >= 0 && end > start);
  const signedRead = server.slice(start, end);
  assert.match(signedRead, /'cache-control': responseHeaders\['cache-control'\] \|\| 'no-store'/);
  assert.match(server, /'cache-control': 'no-store, private, max-age=0', 'pragma': 'no-cache'/);
});

test('item111: geofencing does not console.log coordinates', () => {
  const geofencing = fs.readFileSync(path.join(__dirname, '../src/geofencing.js'), 'utf8');
  assert.doesNotMatch(geofencing, /console\.log\([^\n]*coordinates/);
});

test('item111: coordinate and geometry fields are redacted from logs and excluded from production telemetry', () => {
  const { redactSensitive, productionBoundary } = require('../src/observability');
  const raw = {
    latitude: 30.0444,
    longitude: 31.2357,
    coordinates: [31.2357, 30.0444],
    geometry: { type: 'Point', coordinates: [31.2357, 30.0444] },
    mapFeatureId: 'feature-a'
  };
  const redacted = redactSensitive(raw);
  for (const key of ['latitude', 'longitude', 'coordinates', 'geometry']) {
    assert.equal(redacted[key], '[REDACTED]', key + ' must never be emitted in logs');
  }
  assert.equal(redacted.mapFeatureId, 'feature-a');

  const production = productionBoundary({
    route: 'GET /api/v1/dispatcher-map',
    organizationId: 'org-a',
    latitude: 30.0444,
    longitude: 31.2357,
    coordinates: [31.2357, 30.0444],
    geometry: raw.geometry
  });
  assert.deepEqual(Object.keys(production).sort(), ['organizationId', 'route']);
  for (const key of ['latitude', 'longitude', 'coordinates', 'geometry']) {
    assert.equal(Object.hasOwn(production, key), false, key + ' must be excluded from production telemetry');
  }
});

test('item111: runtime request metrics record only the path and never query-string coordinates', () => {
  const server = fs.readFileSync(path.join(__dirname, '../src/server.js'), 'utf8');
  assert.ok(server.includes("String((req.url || '').split('?')[0])"),
    'runtime request metrics must exclude query parameters containing map bounds');
});
