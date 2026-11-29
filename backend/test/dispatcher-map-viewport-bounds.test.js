'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');

const viewportHelpers = import('../web/dispatcher-map-viewport.mjs');

function queryBounds(query) {
  const params = Object.fromEntries(query.entries());
  return {
    west: Number(params.west),
    south: Number(params.south),
    east: Number(params.east),
    north: Number(params.north),
    limit: Number(params.limit)
  };
}

test('regular viewport remains one canonical request with the 1000-feature ceiling', async () => {
  const { buildViewportQueries } = await viewportHelpers;
  const queries = buildViewportQueries({ west: 30, south: 20, east: 34, north: 24 });
  assert.equal(queries.length, 1);
  assert.deepEqual(queryBounds(queries[0]), {
    west: 30, south: 20, east: 34, north: 24, limit: 1000
  });
});

test('unwrapped antimeridian viewport is split into two valid canonical envelopes', async () => {
  const { splitViewportBounds, buildViewportQueries, mergeViewportFeatureRows } = await viewportHelpers;
  const envelopes = splitViewportBounds({ west: 170, south: -20, east: 190, north: 20 });
  assert.deepEqual(envelopes, [
    { west: 170, south: -20, east: 180, north: 20 },
    { west: -180, south: -20, east: -170, north: 20 }
  ]);
  const queries = buildViewportQueries({ west: 170, south: -20, east: 190, north: 20 });
  assert.equal(queries.length, 2);
  assert.deepEqual(queries.map(queryBounds), [
    { west: 170, south: -20, east: 180, north: 20, limit: 500 },
    { west: -180, south: -20, east: -170, north: 20, limit: 500 }
  ]);
  for (const query of queries) {
    const bounds = queryBounds(query);
    assert.ok(bounds.west < bounds.east, 'each API envelope must have west < east');
    assert.ok(bounds.limit <= 1000);
  }
});

test('wrapped antimeridian viewport produces the same canonical split', async () => {
  const { splitViewportBounds } = await viewportHelpers;
  assert.deepEqual(
    splitViewportBounds({ west: 170, south: -10, east: -170, north: 10 }),
    [
      { west: 170, south: -10, east: 180, north: 10 },
      { west: -180, south: -10, east: -170, north: 10 }
    ]
  );
});

test('longitude values outside the canonical range are normalized without losing viewport width', async () => {
  const { splitViewportBounds } = await viewportHelpers;
  assert.deepEqual(
    splitViewportBounds({ west: -200, south: -95, east: -170, north: 95 }),
    [
      { west: 160, south: -90, east: 180, north: 90 },
      { west: -180, south: -90, east: -170, north: 90 }
    ]
  );
});

test('world-wide bounds use one canonical envelope', async () => {
  const { splitViewportBounds } = await viewportHelpers;
  assert.deepEqual(
    splitViewportBounds({ west: -180, south: -85, east: 180, north: 85 }),
    [{ west: -180, south: -85, east: 180, north: 85 }]
  );
});

test('invalid or degenerate latitude and longitude bounds fail closed', async () => {
  const { splitViewportBounds } = await viewportHelpers;
  assert.equal(splitViewportBounds({ west: 0, south: 10, east: 10, north: 10 }), null);
  assert.equal(splitViewportBounds({ west: 0, south: Number.NaN, east: 10, north: 20 }), null);
  assert.equal(splitViewportBounds({ west: 10, south: 0, east: 10, north: 20 }), null);
});

test('split responses deduplicate stable feature IDs and enforce a global cap', async () => {
  const { mergeViewportFeatureRows } = await viewportHelpers;
  const merged = mergeViewportFeatureRows([
    { spatialFeatures: [{ id: 'a' }, { id: 'b' }] },
    { spatialFeatures: [{ id: 'b' }, { id: 'c' }] }
  ]);
  assert.deepEqual(merged, [{ id: 'a' }, { id: 'b' }, { id: 'c' }]);

  const bounded = mergeViewportFeatureRows([
    { spatialFeatures: Array.from({ length: 700 }, (_, i) => ({ id: 'east-' + i })) },
    { spatialFeatures: Array.from({ length: 700 }, (_, i) => ({ id: 'west-' + i })) }
  ]);
  assert.equal(bounded.length, 1000);
  assert.equal(new Set(bounded.map(item => item.id)).size, 1000);
});

test('rows without IDs are retained but identified rows are still deduplicated', async () => {
  const { mergeViewportFeatureRows } = await viewportHelpers;
  assert.deepEqual(mergeViewportFeatureRows([
    { spatialFeatures: [{ name: 'anonymous' }, { id: 0 }] },
    { spatialFeatures: [{ name: 'anonymous' }, { id: 0 }] }
  ]), [{ name: 'anonymous' }, { id: 0 }, { name: 'anonymous' }]);
});

test('zero merge cap returns an empty list', async () => {
  const { mergeViewportFeatureRows } = await viewportHelpers;
  assert.deepEqual(mergeViewportFeatureRows([{ spatialFeatures: [{ id: 'a' }] }], 0), []);
});
