'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { performance } = require('node:perf_hooks');
const { buildH3FeatureCollection } = require('../web/dispatcher-map-h3.mjs');
test('H3 aggregation benchmark remains bounded for 10k deterministic coordinates', async () => {
  // The upstream browser ESM build references __dirname in its Node branch.
  // Use the same pinned package's CommonJS build for Node-only measurements.
  const h3 = require('../web/vendor/h3-js/4.2.1/dist/h3-js.js');
  const points = Array.from({ length:10000 }, (_,i) => ({ latitude:29.5+(i%100)*0.012, longitude:30.5+Math.floor(i/100)*0.012 }));
  const started = performance.now();
  const result = buildH3FeatureCollection(h3, points, 7);
  const durationMs = performance.now() - started;
  assert.ok(result.features.length > 0);
  assert.ok(result.features.length <= points.length);
  assert.ok(durationMs < 10000, '10k point H3 aggregation must complete within 10 seconds');
  process.stdout.write(JSON.stringify({ benchmark:'H3-10k', points:points.length, cells:result.features.length, durationMs:Number(durationMs.toFixed(2)), pointsPerSecond:Math.round(points.length/(durationMs/1000)), resolution:7, synthetic:true }) + '\n');
}, { timeout:15000 });
