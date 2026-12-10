'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('item111: map viewport path sets no-store and records audit action', () => {
  const server = fs.readFileSync(path.join(__dirname, '../src/server.js'), 'utf8');
  assert.match(server, /\/api\/v1\/map\/viewport/);
  assert.match(server, /map_viewport_access/);
  assert.match(server, /no-store, private, max-age=0/);
  assert.match(server, /'cache-control': 'no-store'/);
});

test('item111: geofencing does not console.log coordinates', () => {
  const geofencing = fs.readFileSync(path.join(__dirname, '../src/geofencing.js'), 'utf8');
  assert.doesNotMatch(geofencing, /console\.log\([^\n]*coordinates/);
});
test('item111: coordinates and geometry are redacted from logs and excluded from production telemetry', () => {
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
