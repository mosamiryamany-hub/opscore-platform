'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const backend = path.join(__dirname, '..');
const web = path.join(backend, 'web');

test('technician trail GeoJSON validation accepts only safe tenant API geometry and properties', async () => {
  const { validateTechnicianTrailCollection } = await import('../web/dispatcher-map-trails.mjs');
  const valid = validateTechnicianTrailCollection({ type: 'FeatureCollection', features: [
    { type: 'Feature', geometry: { type: 'LineString', coordinates: [[31.2, 30.0], [31.3, 30.1]] }, properties: { technicianId: 'tech-1', pointCount: 2, email: 'private@example.test' } },
    { type: 'Feature', geometry: { type: 'Point', coordinates: [31.4, 30.2] }, properties: { technicianId: 'tech-2', pointCount: 1, tenantId: 'secret' } }
  ] });
  assert.equal(valid.features.length, 2);
  assert.deepEqual(valid.features[0].properties, { technicianId: 'tech-1', pointCount: 2 });
  assert.equal(JSON.stringify(valid).includes('private@example.test'), false);
  assert.equal(JSON.stringify(valid).includes('secret'), false);
  for (const geometry of [
    { type: 'Point', coordinates: [181, 0] },
    { type: 'Point', coordinates: [0, 91] },
    { type: 'Point', coordinates: ['31.2', 30] },
    { type: 'LineString', coordinates: [[0, 0]] },
    { type: 'LineString', coordinates: [[0, 0], [NaN, 2]] },
    { type: 'Polygon', coordinates: [] }
  ]) {
    const out = validateTechnicianTrailCollection({ type: 'FeatureCollection', features: [{ type: 'Feature', geometry, properties: { technicianId: 'tech' } }] });
    assert.equal(out.features.length, 0);
  }
  assert.throws(() => validateTechnicianTrailCollection({ type: 'FeatureCollection', features: 'bad' }), /GEOJSON_INVALID/);
});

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
  assert.match(js, /validateTechnicianTrailCollection/);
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
  assert.match(js, /pointCount/);
  assert.match(js, /foreground/i);
  assert.match(js, /not a live sensor stream|not a continuous sensor stream/i);
  assert.doesNotMatch(js, /Math\.random|faker|mock|sample telemetry/i);
});

test('external telephony, road ETA and physical sensor connections are never overstated', () => {
  const contactCenter = fs.readFileSync(path.join(backend, 'src', 'ai-contact-center.js'), 'utf8');
  const contactRoom = fs.readFileSync(path.join(web, 'contact-center-room.html'), 'utf8');
  const mapHtml = fs.readFileSync(path.join(web, 'dispatcher-map.html'), 'utf8');
  const twinHtml = fs.readFileSync(path.join(web, 'digital-twin-room.html'), 'utf8');

  assert.match(contactCenter, /pstnSipWhatsAppEmail:\s*externalChannelsConfigured === 3 \? 'configured_not_live_tested' : externalChannelsConfigured > 0 \? 'partially_configured_not_live_tested' : 'adapters_implemented_credentials_required'/);
  assert.match(contactRoom, /PSTN\/SIP transfer, WhatsApp\/email routing and call recording are not represented as active/i);
  // Boundary must remain honest: routing works only with owner-operated OSRM; never claim a live/public provider.
  assert.match(mapHtml, /Road-network ETA is not available until a routing provider is connected/i);
  assert.match(mapHtml, /owner-operated OSRM service/i);
  assert.match(mapHtml, /no public demo/i);
  assert.doesNotMatch(mapHtml, /public OSRM demo|router\.project-osrm\.org|live traffic connected/i);
  assert.match(twinHtml, /SCADA\/IoT ingestion/i);
  assert.match(twinHtml, /sensor and telephony providers remain NOT CONNECTED/i);
});
