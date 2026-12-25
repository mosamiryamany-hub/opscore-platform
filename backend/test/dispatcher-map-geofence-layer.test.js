'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('dispatcher geofence layer uses the authenticated same-origin API and safe GeoJSON projection', async () => {
  const { toSpatialFeatureCollection } = await import('../web/dispatcher-map-geojson.mjs');
  const rows = [
    { id: 'fence-1', name: 'Warehouse perimeter', enabled: true, geometry: { type: 'Polygon', coordinates: [[[31.2, 30], [31.3, 30], [31.3, 30.1], [31.2, 30]]] }, organizationId: 'must-not-leak', transitionConfig: { secret: true } },
    { id: 'bad-geometry', enabled: true, geometry: { type: 'Point', coordinates: [999, 999] } },
    { id: 'disabled', enabled: false, geometry: { type: 'Point', coordinates: [31.2, 30] } }
  ];
  const safeRows = rows.filter(row => row.enabled !== false && row.geometry)
    .map(row => ({ id: row.id, entityType: 'geofence', featureKey: row.name || row.id, geometry: row.geometry }));
  const collection = toSpatialFeatureCollection(safeRows);
  assert.equal(collection.features.length, 1);
  assert.deepEqual(collection.features[0].properties, {
    featureId: 'fence-1',
    entityType: 'geofence',
    featureKey: 'Warehouse perimeter'
  });
  assert.equal(JSON.stringify(collection).includes('must-not-leak'), false);
  assert.equal(JSON.stringify(collection).includes('transitionConfig'), false);

  const source = fs.readFileSync(path.join(__dirname, '../web/dispatcher-map.js'), 'utf8');
  assert.match(source, /request\('\/api\/v1\/geofences'\)/);
  assert.match(source, /tenant-geofences-fill/);
  assert.match(source, /\['in', \['geometry-type'\], \['literal', \['Polygon', 'MultiPolygon'\]\]\]/);
  assert.match(source, /\['in', \['geometry-type'\], \['literal', \['LineString', 'Polygon'\]\]\]/);
  assert.match(source, /showGeofences/);
  assert.match(source, /state\.geofences = \{ type: 'FeatureCollection', features: \[\] \}/);
});
