'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
let buildH3FeatureCollection;
test.before(async () => { ({ buildH3FeatureCollection } = await import('../web/dispatcher-map-h3.mjs')); });
const h3 = { latLngToCell(lat, lon, resolution) { return 'r' + resolution + ':' + Math.floor(lat) + ':' + Math.floor(lon); }, cellToBoundary() { return [[0,0],[1,0],[1,1],[0,1]]; } };
test('H3 aggregation is deterministic and counts authorized valid points only', () => {
  const result = buildH3FeatureCollection(h3, [{ latitude:30.1, longitude:31.1 }, { latitude:30.8, longitude:31.8 }, { latitude:31.1, longitude:32.1 }, { latitude:999, longitude:0 }], 7);
  assert.equal(result.features.length, 2);
  assert.deepEqual(result.features.map(x => x.properties.pointCount), [2,1]);
  assert.equal(result.features[0].geometry.coordinates[0][0].length, 2);
});
test('H3 rejects invalid resolution, missing engine and excessive points', () => {
  assert.throws(() => buildH3FeatureCollection(null, [], 7), { message:'H3_ENGINE_UNAVAILABLE' });
  assert.throws(() => buildH3FeatureCollection(h3, [], 16), { message:'H3_RESOLUTION_INVALID' });
  assert.throws(() => buildH3FeatureCollection(h3, new Array(10001).fill({latitude:0,longitude:0}), 7), { message:'H3_POINT_LIMIT_EXCEEDED' });
});
