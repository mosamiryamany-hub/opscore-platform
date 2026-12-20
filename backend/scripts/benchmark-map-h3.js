'use strict';
const { performance } = require('node:perf_hooks');
const { buildH3FeatureCollection } = require('../web/dispatcher-map-h3.mjs');
async function main() {
  // The upstream browser ESM build references __dirname in its Node branch.
  // Use the same pinned package's CommonJS build for Node-only measurements.
  const h3 = require('../web/vendor/h3-js/4.2.1/dist/h3-js.js');
  const count = Math.min(10000, Math.max(100, Number(process.env.H3_BENCHMARK_POINTS) || 10000));
  const points = Array.from({ length: count }, (_, i) => ({ latitude: 29.5 + (i % 100) * 0.012, longitude: 30.5 + Math.floor(i / 100) * 0.012 }));
  const started = performance.now();
  const result = buildH3FeatureCollection(h3, points, 7);
  const durationMs = performance.now() - started;
  const report = { schemaVersion:'opscore.h3-benchmark.v1', dataset:'deterministic synthetic coordinates; not customer or production telemetry', points:count, cells:result.features.length, durationMs:Number(durationMs.toFixed(2)), pointsPerSecond:Math.round(count / (durationMs / 1000)), resolution:7 };
  process.stdout.write(JSON.stringify(report, null, 2) + '\n');
  if (!result.features.length || durationMs > 10000) throw new Error('H3_BENCHMARK_ACCEPTANCE_FAILED');
}
main().catch(error => { process.stderr.write(String(error.stack || error) + '\n'); process.exitCode = 1; });
