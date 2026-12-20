'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { normalizeOsrmRoute } = require('../src/osrm-route-contract');

test('normalizes a valid OSRM GeoJSON route without leaking provider response fields', () => {
  const result = normalizeOsrmRoute({
    distance: 1250.5,
    duration: 180,
    geometry: { type: 'LineString', coordinates: [[31.2, 30.0], [31.3, 30.1]] },
    legs: [{ steps: ['provider details are not returned'] }]
  });
  assert.deepEqual(result, {
    distanceMeters: 1250.5,
    durationSeconds: 180,
    geometry: { type: 'LineString', coordinates: [[31.2, 30.0], [31.3, 30.1]] }
  });
});

test('rejects missing, malformed, oversized, or out-of-range route geometry', () => {
  for (const route of [
    null,
    { distance: 1, duration: 1, geometry: { type: 'Point', coordinates: [0, 0] } },
    { distance: 1, duration: 1, geometry: { type: 'LineString', coordinates: [[0, 0]] } },
    { distance: 1, duration: 1, geometry: { type: 'LineString', coordinates: [[181, 0], [0, 0]] } },
    { distance: 1, duration: 1, geometry: { type: 'LineString', coordinates: [[0, 91], [0, 0]] } },
    { distance: -1, duration: 1, geometry: { type: 'LineString', coordinates: [[0, 0], [1, 1]] } },
    { distance: 1, duration: NaN, geometry: { type: 'LineString', coordinates: [[0, 0], [1, 1]] } },
    { distance: 1, duration: 1, geometry: { type: 'LineString', coordinates: Array.from({ length: 10001 }, () => [0, 0]) } }
  ]) assert.throws(() => normalizeOsrmRoute(route), { message: 'OSRM_ROUTE_FAILED' });
});
