'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const backend = path.join(__dirname, '..');
const web = path.join(backend, 'web');

test('Dispatcher Map exposes an opt-in tenant-scoped technician trail layer', () => {
  const html = fs.readFileSync(path.join(web, 'dispatcher-map.html'), 'utf8');
  const js = fs.readFileSync(path.join(web, 'dispatcher-map.js'), 'utf8');
  const server = fs.readFileSync(path.join(backend, 'src', 'server.js'), 'utf8');

  assert.match(html, /id="showTechnicianTrails"/);
  assert.match(html, /foreground GPS trails/i);
  assert.match(html, /data-external-assets="disabled"/);
  assert.match(js, /\/api\/v1\/technicians\/trail\.geojson/);
  assert.match(js, /technician-trails/);
  assert.match(js, /technician-trail-points/);
  assert.match(js, /LineString/);
  assert.match(js, /lastAppliedTrailSequence/);
  assert.match(server, /url\.pathname === '\/api\/v1\/technicians\/trail\.geojson'/);
  assert.match(server, /store\.getTechnicianTrailGeoJSON\(c/);
});

test('Digital Twin shows persisted foreground trail coverage without claiming sensor streaming', () => {
  const html = fs.readFileSync(path.join(web, 'digital-twin-room.html'), 'utf8');
  const js = fs.readFileSync(path.join(web, 'digital-twin-room.js'), 'utf8');

  assert.match(html, /fieldTrailCount/);
  assert.match(html, /Foreground technician GPS trail/i);
  assert.match(js, /\/api\/v1\/technicians\/trail\.geojson/);
  assert.match(js, /recordedAt/);
  assert.match(js, /foreground/i);
  assert.match(js, /not a live sensor stream|not a continuous sensor stream/i);
  assert.doesNotMatch(js, /Math\.random|faker|mock|sample telemetry/i);
});
