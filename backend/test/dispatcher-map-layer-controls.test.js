'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const read = relative => fs.readFileSync(path.join(__dirname, '..', relative), 'utf8');

test('dispatcher map exposes independent, accessible visibility controls for persisted and authorized layers', () => {
  const html = read('web/dispatcher-map.html');
  const client = read('web/dispatcher-map.js');
  assert.match(html, /id="showCheckins"[^>]*checked/);
  assert.match(html, /id="showSpatialFeatures"[^>]*checked/);
  assert.match(html, /id="showTechnicianTrails"[^>]*disabled/);
  assert.match(client, /function applyLayerVisibility\(\)/);
  assert.match(client, /technician-checkins/);
  assert.match(client, /tenant-spatial-polygons.*tenant-spatial-lines.*tenant-spatial-points/s);
  assert.match(client, /setLayoutProperty\(id, 'visibility'/);
  assert.match(client, /showCheckins.*addEventListener\('change'/s);
  assert.match(client, /showSpatialFeatures.*addEventListener\('change'/s);
});

test('layer visibility controls do not change API scope or enable external map assets', () => {
  const html = read('web/dispatcher-map.html');
  const client = read('web/dispatcher-map.js');
  assert.match(html, /data-external-assets="disabled"/);
  assert.match(client, /request\('\/api\/v1\/map\/viewport\?/);
  assert.match(client, /request\('\/api\/v1\/dispatcher-map\/v2'/);
  assert.match(client, /request\('\/api\/v1\/technicians\/trail\.geojson/);
});
