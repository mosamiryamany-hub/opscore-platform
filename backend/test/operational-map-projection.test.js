'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const projectionPromise = import('../web/operational-map-projection.mjs');

test('coordinate validation rejects non-finite, out-of-range, and null-island placeholders', async () => {
  const { isValidOperationalCoordinate } = await projectionPromise;
  assert.equal(isValidOperationalCoordinate(31.2, 30.0), true);
  assert.equal(isValidOperationalCoordinate(-180, -90), true);
  assert.equal(isValidOperationalCoordinate(180, 90), true);
  assert.equal(isValidOperationalCoordinate(0, 0), false);
  assert.equal(isValidOperationalCoordinate(181, 0), false);
  assert.equal(isValidOperationalCoordinate(0, 91), false);
  assert.equal(isValidOperationalCoordinate(Number.NaN, 30), false);
  assert.equal(isValidOperationalCoordinate(31, Number.POSITIVE_INFINITY), false);
  assert.equal(isValidOperationalCoordinate('31.2', '30.1'), true);
  assert.equal(isValidOperationalCoordinate('x', 30), false);
});

test('entity type normalization maps aliases and rejects unknowns', async () => {
  const { normalizeEntityType } = await projectionPromise;
  assert.equal(normalizeEntityType('sites'), 'site');
  assert.equal(normalizeEntityType('workOrders'), 'work_order');
  assert.equal(normalizeEntityType('warehouse'), 'warehouse');
  assert.equal(normalizeEntityType('technician'), null);
  assert.equal(normalizeEntityType(''), null);
});

test('projection emits stable typed IDs and strict property allowlist', async () => {
  const { projectOperationalRecord, assertProjectionPrivacy } = await projectionPromise;
  const feature = projectOperationalRecord({
    id: 'site_1',
    entityType: 'site',
    name: 'Cairo Depot',
    status: 'active',
    longitude: 31.2357,
    latitude: 30.0444,
    organizationId: 'org_secret',
    customerEmail: 'leak@example.test',
    accessToken: 'never'
  });
  assert.equal(feature.id, 'site:site_1');
  assert.equal(feature.geometry.coordinates[0], 31.2357);
  assert.deepEqual(Object.keys(feature.properties).sort(), [
    'entityType', 'featureId', 'featureKey', 'kind', 'label', 'priority', 'status'
  ].sort());
  assert.equal(feature.properties.label, 'Cairo Depot');
  assert.equal(JSON.stringify(feature).includes('org_secret'), false);
  assert.equal(JSON.stringify(feature).includes('leak@example.test'), false);
  assert.equal(assertProjectionPrivacy({ type: 'FeatureCollection', features: [feature] }).ok, true);
});

test('projection rejects records without coordinates or with null-island', async () => {
  const { projectOperationalRecord } = await projectionPromise;
  assert.equal(projectOperationalRecord({ id: 'a', entityType: 'site', name: 'No coords' }), null);
  assert.equal(projectOperationalRecord({
    id: 'b', entityType: 'asset', longitude: 0, latitude: 0, name: 'Null island'
  }), null);
  assert.equal(projectOperationalRecord({
    id: 'c', entityType: 'warehouse', geometry: { type: 'Point', coordinates: [0, 0] }
  }), null);
});

test('collection projection supports grouped source payloads and deterministic truncation', async () => {
  const { projectOperationalCollection, DEFAULT_FEATURE_CEILING } = await projectionPromise;
  const records = [];
  for (let i = 0; i < 5; i += 1) {
    records.push({
      id: `asset_${i}`,
      entityType: 'asset',
      name: `Asset ${i}`,
      longitude: 31 + i * 0.01,
      latitude: 30 + i * 0.01
    });
  }
  const collection = projectOperationalCollection(
    { assets: records, sites: [{ id: 'site_z', name: 'Z', longitude: 32, latitude: 31 }] },
    { featureCeiling: 3, sequence: 9 }
  );
  assert.equal(collection.type, 'FeatureCollection');
  assert.equal(collection.features.length, 3);
  assert.equal(collection.meta.sequence, 9);
  assert.equal(collection.meta.truncation.applied, true);
  assert.equal(collection.meta.truncation.limit, 3);
  assert.equal(collection.meta.truncation.inputCount, 6);
  assert.equal(collection.meta.truncation.omittedCount, 3);
  assert.equal(collection.features[0].properties.entityType, 'site');
  assert.equal(DEFAULT_FEATURE_CEILING, 1000);
});

test('stale response ordering refuses older sequences', async () => {
  const { shouldApplyProjectionResponse } = await projectionPromise;
  assert.equal(shouldApplyProjectionResponse(3, 3), true);
  assert.equal(shouldApplyProjectionResponse(2, 3), false);
  assert.equal(shouldApplyProjectionResponse(4, 3), false);
  assert.equal(shouldApplyProjectionResponse('x', 1), false);
});

test('two-tenant privacy: projection never carries foreign tenant markers', async () => {
  const { projectOperationalCollection, assertProjectionPrivacy } = await projectionPromise;
  const tenantA = projectOperationalCollection({
    sites: [{ id: 's1', name: 'A', longitude: 31.1, latitude: 30.1, organizationId: 'org_a' }]
  });
  const tenantB = projectOperationalCollection({
    sites: [{ id: 's2', name: 'B', longitude: 32.1, latitude: 31.1, organizationId: 'org_b' }]
  });
  assert.equal(assertProjectionPrivacy(tenantA).ok, true);
  assert.equal(assertProjectionPrivacy(tenantB).ok, true);
  assert.equal(JSON.stringify(tenantA).includes('org_a'), false);
  assert.equal(JSON.stringify(tenantB).includes('org_b'), false);
  assert.notEqual(tenantA.features[0].id, tenantB.features[0].id);
});

test('work_order and warehouse records project with validated geometry only', async () => {
  const { projectOperationalCollection } = await projectionPromise;
  const collection = projectOperationalCollection({
    warehouses: [{ id: 'wh1', name: 'Main WH', location: { lng: 31.3, lat: 30.2 }, status: 'open' }],
    workOrders: [{
      id: 'wo1',
      number: 'WO-100',
      title: 'Inspect pump',
      priority: 'high',
      geometry: { type: 'Point', coordinates: [31.4, 30.3] }
    }],
    assets: [{ id: 'bad', name: 'No geo' }]
  });
  assert.equal(collection.features.length, 2);
  assert.equal(collection.meta.rejected.invalidCoordinate, 1);
  const types = collection.features.map(f => f.properties.entityType).sort();
  assert.deepEqual(types, ['warehouse', 'work_order']);
});
