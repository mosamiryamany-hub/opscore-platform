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

test('entity type normalization maps aliases including facility and store', async () => {
  const { normalizeEntityType } = await projectionPromise;
  assert.equal(normalizeEntityType('sites'), 'site');
  assert.equal(normalizeEntityType('facility'), 'facility');
  assert.equal(normalizeEntityType('facilities'), 'facility');
  assert.equal(normalizeEntityType('store'), 'store');
  assert.equal(normalizeEntityType('stores'), 'store');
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

test('facility and store records project with validated coordinates', async () => {
  const { projectOperationalRecord, projectOperationalCollection } = await projectionPromise;
  const facility = projectOperationalRecord({
    id: 'fac_1',
    entityType: 'facility',
    name: 'Plant North',
    longitude: 31.5,
    latitude: 30.2,
    status: 'open'
  });
  assert.equal(facility.properties.entityType, 'facility');
  assert.equal(facility.id, 'facility:fac_1');

  const store = projectOperationalRecord({
    id: 'store_9',
    entityType: 'store',
    name: 'Retail Hub',
    geometry: { type: 'Point', coordinates: [32.1, 31.1] }
  });
  assert.equal(store.properties.entityType, 'store');

  const collection = projectOperationalCollection({
    facilities: [{ id: 'f2', name: 'F2', longitude: 33, latitude: 29 }],
    stores: [{ id: 's2', name: 'S2', longitude: 34, latitude: 28 }]
  });
  assert.equal(collection.meta.acceptedByType.facility, 1);
  assert.equal(collection.meta.acceptedByType.store, 1);
});

test('all six PostGIS entity types project from spatialFeatures-shaped rows', async () => {
  const { projectOperationalCollection, POSTGIS_OPERATIONAL_ENTITY_TYPES, assertProjectionPrivacy } =
    await projectionPromise;
  assert.deepEqual(POSTGIS_OPERATIONAL_ENTITY_TYPES, [
    'site', 'facility', 'warehouse', 'store', 'asset', 'work_order'
  ]);
  const spatialFeatures = POSTGIS_OPERATIONAL_ENTITY_TYPES.map((entityType, index) => ({
    id: `gis-${entityType}`,
    entityType,
    entityId: `ent-${entityType}`,
    featureKey: `${entityType}-key`,
    geometry: { type: 'Point', coordinates: [31 + index * 0.01, 30 + index * 0.01] },
    properties: { organizationId: 'must-not-leak', email: 'x@y.z' }
  }));
  const collection = projectOperationalCollection({ spatialFeatures });
  assert.equal(collection.features.length, 6);
  for (const entityType of POSTGIS_OPERATIONAL_ENTITY_TYPES) {
    assert.equal(collection.meta.acceptedByType[entityType], 1, entityType);
  }
  assert.equal(assertProjectionPrivacy(collection).ok, true);
  assert.equal(JSON.stringify(collection).includes('must-not-leak'), false);
  assert.equal(JSON.stringify(collection).includes('x@y.z'), false);
});

test('viewport response collector feeds sites, spatial features, and work-order checkins', async () => {
  const {
    collectOperationalSourceFromViewportResponses,
    projectOperationalCollection
  } = await projectionPromise;
  const source = collectOperationalSourceFromViewportResponses([
    {
      sites: [{ id: 'site_a', name: 'Site A', longitude: 31.1, latitude: 30.1 }],
      spatialFeatures: [
        {
          id: 'gis-wh',
          entityType: 'warehouse',
          featureKey: 'wh-1',
          geometry: { type: 'Point', coordinates: [31.2, 30.2] }
        },
        {
          id: 'gis-asset',
          entityType: 'asset',
          featureKey: 'pump',
          geometry: { type: 'Point', coordinates: [31.3, 30.3] }
        }
      ],
      checkins: [
        {
          work_order_id: 'wo_1',
          status: 'checked_in',
          longitude: 31.4,
          latitude: 30.4
        }
      ]
    },
    {
      // antimeridian second envelope — dedupe site
      sites: [{ id: 'site_a', name: 'Site A', longitude: 31.1, latitude: 30.1 }],
      spatialFeatures: [],
      checkins: []
    }
  ]);
  assert.equal(source.sites.length, 1);
  assert.equal(source.spatialFeatures.length, 2);
  assert.equal(source.workOrders.length, 1);
  const collection = projectOperationalCollection(source);
  assert.ok(collection.meta.acceptedByType.site >= 1);
  assert.ok(collection.meta.acceptedByType.warehouse >= 1);
  assert.ok(collection.meta.acceptedByType.asset >= 1);
  assert.ok(collection.meta.acceptedByType.work_order >= 1);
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

test('10k feature input truncates deterministically to ceiling with stable performance budget', async () => {
  const { projectOperationalCollection } = await projectionPromise;
  const assets = [];
  for (let i = 0; i < 10000; i += 1) {
    assets.push({
      id: `a${i}`,
      entityType: 'asset',
      name: `A${i}`,
      longitude: ((i % 179) + 1) * 0.1,
      latitude: ((i % 89) + 1) * 0.1
    });
  }
  const started = process.hrtime.bigint();
  const collection = projectOperationalCollection({ assets }, { featureCeiling: 1000 });
  const elapsedMs = Number(process.hrtime.bigint() - started) / 1e6;
  assert.equal(collection.features.length, 1000);
  assert.equal(collection.meta.truncation.inputCount, 10000);
  assert.equal(collection.meta.truncation.omittedCount, 9000);
  assert.equal(collection.features[0].id, 'asset:a0');
  assert.equal(collection.features[999].id, 'asset:a999');
  // Pure projection of 10k records should complete well under 2s on CI runners.
  assert.ok(elapsedMs < 2000, `projection too slow: ${elapsedMs}ms`);
});

test('stale response ordering refuses older sequences', async () => {
  const { shouldApplyProjectionResponse } = await projectionPromise;
  assert.equal(shouldApplyProjectionResponse(3, 3), true);
  assert.equal(shouldApplyProjectionResponse(2, 3), false);
  assert.equal(shouldApplyProjectionResponse(4, 3), false);
  assert.equal(shouldApplyProjectionResponse('x', 1), false);
});

test('failure clear helper returns empty collection for auth/network clear path', async () => {
  const { emptyOperationalCollection } = await projectionPromise;
  assert.deepEqual(emptyOperationalCollection(), { type: 'FeatureCollection', features: [] });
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
