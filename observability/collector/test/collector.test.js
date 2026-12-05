'use strict';

const test = require('node:test');
const assert = require('node:assert');
const { Aggregator, IngestError } = require('../src/aggregator');
const { normalizeOtlpMetrics } = require('../src/otlp-ingest');
const { renderMetrics } = require('../src/prometheus');
const { createCollector, signature } = require('../src/server');

function sample(instanceId, requests, errors, count, startedAtMs) {
  return {
    instanceId: instanceId,
    startedAtMs: startedAtMs || 1000,
    observedAtMs: 2000,
    counters: { requests: requests, errors: errors },
    histogram: {
      bounds: [50, 100, 250],
      counts: [count, 0, 0, 0],
      sum: count * 40,
      count: count
    }
  };
}

test('aggregates counters and histograms across instances', function () {
  const agg = new Aggregator({ now: function () { return 5000; } });
  agg.ingest(sample('inst-a', 100, 5, 10));
  agg.ingest(sample('inst-b', 50, 1, 4));
  const snap = agg.snapshot();
  assert.strictEqual(snap.counters.requests, 150);
  assert.strictEqual(snap.counters.errors, 6);
  assert.strictEqual(snap.histogram.count, 14);
  assert.strictEqual(snap.histogram.counts[0], 14);
  assert.strictEqual(snap.instances, 2);
  assert.strictEqual(snap.staleInstances, 0);
});

test('keeps totals monotonic when a serverless instance restarts', function () {
  const agg = new Aggregator({ now: function () { return 5000; } });
  agg.ingest(sample('inst-a', 100, 5, 10, 1000));
  agg.ingest(sample('inst-a', 120, 6, 12, 1000));
  assert.strictEqual(agg.snapshot().counters.requests, 120);
  const result = agg.ingest(sample('inst-a', 7, 0, 1, 2000));
  assert.strictEqual(result.reset, true);
  const snap = agg.snapshot();
  assert.strictEqual(snap.counters.requests, 127);
  assert.strictEqual(snap.counters.errors, 6);
  assert.strictEqual(snap.histogram.count, 13);
  assert.strictEqual(snap.resetsTotal, 1);
});

test('detects a counter reset even when the start time is unchanged', function () {
  const agg = new Aggregator({ now: function () { return 5000; } });
  agg.ingest(sample('inst-a', 40, 2, 4));
  agg.ingest(sample('inst-a', 3, 0, 1));
  const snap = agg.snapshot();
  assert.strictEqual(snap.counters.requests, 43);
  assert.strictEqual(snap.resetsTotal, 1);
});

test('rejects invalid samples without corrupting state', function () {
  const agg = new Aggregator({ now: function () { return 5000; } });
  agg.ingest(sample('inst-a', 10, 1, 1));
  assert.throws(function () { agg.ingest({ instanceId: 'bad id!', startedAtMs: 1, counters: { requests: 1, errors: 0 } }); }, IngestError);
  assert.throws(function () { agg.ingest(sample('inst-a', -1, 0, 0)); }, /COUNTERS_INVALID/);
  assert.throws(function () {
    agg.ingest({
      instanceId: 'inst-a',
      startedAtMs: 1000,
      counters: { requests: 11, errors: 1 },
      histogram: { bounds: [50, 100], counts: [1, 1, 1], sum: 10, count: 5 }
    });
  }, /HISTOGRAM_COUNT_MISMATCH/);
  assert.strictEqual(agg.snapshot().counters.requests, 10);
  assert.strictEqual(agg.snapshot().rejectedTotal, 3);
});

test('rejects histogram bound drift so aggregation stays valid', function () {
  const agg = new Aggregator({ now: function () { return 5000; } });
  agg.ingest(sample('inst-a', 10, 0, 1));
  assert.throws(function () {
    agg.ingest({
      instanceId: 'inst-a',
      startedAtMs: 1000,
      counters: { requests: 11, errors: 0 },
      histogram: { bounds: [10, 20], counts: [1, 0, 0], sum: 5, count: 1 }
    });
  }, /HISTOGRAM_BOUNDS_DRIFT/);
});

test('marks stale instances and prunes beyond retention', function () {
  let clock = 10000;
  const agg = new Aggregator({ now: function () { return clock; }, staleAfterMs: 1000, retentionMs: 5000 });
  agg.ingest(sample('inst-a', 10, 0, 1));
  clock = 12000;
  assert.strictEqual(agg.snapshot().staleInstances, 1);
  assert.strictEqual(agg.snapshot().counters.requests, 10);
  clock = 20000;
  assert.strictEqual(agg.prune(), 1);
  assert.strictEqual(agg.snapshot().counters.requests, 0);
  assert.strictEqual(agg.snapshot().prunedTotal, 1);
});

test('state survives a collector restart', function () {
  const agg = new Aggregator({ now: function () { return 5000; } });
  agg.ingest(sample('inst-a', 100, 3, 5));
  const state = JSON.parse(JSON.stringify(agg.toJSON()));
  const restored = new Aggregator({ now: function () { return 5000; } });
  assert.strictEqual(restored.restore(state), 1);
  restored.ingest(sample('inst-a', 150, 4, 8));
  const snap = restored.snapshot();
  assert.strictEqual(snap.counters.requests, 150);
  assert.strictEqual(snap.counters.errors, 4);
  assert.strictEqual(snap.histogram.count, 8);
});

test('OTLP payload from OpsCore normalizes to a sample', function () {
  const payload = {
    resourceMetrics: [{
      resource: { attributes: [{ key: 'service.instance.id', value: { stringValue: 'vercel-abc' } }] },
      scopeMetrics: [{
        scope: { name: 'opscore' },
        metrics: [
          { name: 'opscore_http_requests_total', sum: { dataPoints: [{ startTimeUnixNano: '1700000000000000000', timeUnixNano: '1700000060000000000', asInt: '250' }] } },
          { name: 'opscore_http_errors_total', sum: { dataPoints: [{ startTimeUnixNano: '1700000000000000000', timeUnixNano: '1700000060000000000', asInt: '9' }] } },
          { name: 'opscore_http_request_duration_ms', histogram: { dataPoints: [{ startTimeUnixNano: '1700000000000000000', timeUnixNano: '1700000060000000000', explicitBounds: [50, 100], bucketCounts: ['200', '40', '10'], sum: 9000, count: 250 }] } }
        ]
      }]
    }]
  };
  const normalized = normalizeOtlpMetrics(payload);
  assert.strictEqual(normalized.instanceId, 'vercel-abc');
  assert.strictEqual(normalized.counters.requests, 250);
  assert.strictEqual(normalized.counters.errors, 9);
  assert.deepStrictEqual(normalized.histogram.bounds, [50, 100]);
  assert.strictEqual(normalized.histogram.count, 250);
  assert.strictEqual(normalized.startedAtMs, 1700000000000);
});

test('OTLP payload without an instance identity is rejected', function () {
  assert.throws(function () {
    normalizeOtlpMetrics({
      resourceMetrics: [{
        resource: { attributes: [] },
        scopeMetrics: [{ metrics: [{ name: 'opscore_http_requests_total', sum: { dataPoints: [{ startTimeUnixNano: '1700000000000000000', asInt: '1' }] } }] }]
      }]
    });
  }, /OTLP_INSTANCE_ID_REQUIRED/);
});

test('exposition renders cumulative buckets and collector self-metrics', function () {
  const agg = new Aggregator({ now: function () { return 5000; } });
  agg.ingest(sample('inst-a', 100, 5, 10));
  const text = renderMetrics(agg.snapshot(), { service: 'opscore', version: 'test' });
  assert.match(text, /opscore_http_requests_total\{service="opscore"\} 100/);
  assert.match(text, /opscore_http_errors_total\{service="opscore"\} 5/);
  assert.match(text, /opscore_http_request_duration_ms_bucket\{service="opscore",le="50"\} 10/);
  assert.match(text, /opscore_http_request_duration_ms_bucket\{service="opscore",le="100"\} 10/);
  assert.match(text, /opscore_http_request_duration_ms_bucket\{service="opscore",le="\+Inf"\} 10/);
  assert.match(text, /opscore_http_request_duration_ms_count\{service="opscore"\} 10/);
  assert.match(text, /opscore_collector_instances 1/);
  assert.match(text, /opscore_collector_build_info\{version="test"\} 1/);
});

test('ingest requires a valid HMAC signature and fresh timestamp', async function () {
  const agg = new Aggregator({ now: function () { return 1700000000000; } });
  const built = createCollector({ aggregator: agg, hmacKey: 'k3y', now: function () { return 1700000000000; } });
  await new Promise(function (resolve) { built.server.listen(0, resolve); });
  const port = built.server.address().port;
  const body = JSON.stringify({
    resourceMetrics: [{
      resource: { attributes: [{ key: 'service.instance.id', value: { stringValue: 'inst-1' } }] },
      scopeMetrics: [{ metrics: [{ name: 'opscore_http_requests_total', sum: { dataPoints: [{ startTimeUnixNano: '1700000000000000000', timeUnixNano: '1700000001000000000', asInt: '5' }] } }] }]
    }]
  });
  try {
    const unsigned = await fetch('http://127.0.0.1:' + port + '/ingest', { method: 'POST', body: body });
    assert.strictEqual(unsigned.status, 401);

    const stale = await fetch('http://127.0.0.1:' + port + '/ingest', {
      method: 'POST',
      headers: { 'x-opscore-timestamp': '1600000000', 'x-opscore-signature': signature('k3y', '1600000000', body) },
      body: body
    });
    assert.strictEqual(stale.status, 401);

    const good = await fetch('http://127.0.0.1:' + port + '/ingest', {
      method: 'POST',
      headers: { 'x-opscore-timestamp': '1700000000', 'x-opscore-signature': signature('k3y', '1700000000', body) },
      body: body
    });
    assert.strictEqual(good.status, 202);
    const accepted = await good.json();
    assert.strictEqual(accepted.instanceId, 'inst-1');

    const metrics = await fetch('http://127.0.0.1:' + port + '/metrics');
    const text = await metrics.text();
    assert.match(text, /opscore_http_requests_total\{service="opscore"\} 5/);

    const health = await (await fetch('http://127.0.0.1:' + port + '/health')).json();
    assert.strictEqual(health.ok, true);
    assert.strictEqual(health.instances, 1);
  } finally {
    await new Promise(function (resolve) { built.server.close(resolve); });
  }
});

test('metrics endpoint honours the scrape bearer token', async function () {
  const built = createCollector({ aggregator: new Aggregator(), metricsToken: 'scrape-token' });
  await new Promise(function (resolve) { built.server.listen(0, resolve); });
  const port = built.server.address().port;
  try {
    assert.strictEqual((await fetch('http://127.0.0.1:' + port + '/metrics')).status, 401);
    const ok = await fetch('http://127.0.0.1:' + port + '/metrics', { headers: { authorization: 'Bearer scrape-token' } });
    assert.strictEqual(ok.status, 200);
    assert.match(await ok.text(), /opscore_collector_build_info/);
  } finally {
    await new Promise(function (resolve) { built.server.close(resolve); });
  }
});