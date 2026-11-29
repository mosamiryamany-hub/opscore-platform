'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {
  createHttpLatencyHistogram,
  observeHttpLatency,
  snapshotHttpLatencyHistogram
} = require('../src/request-latency-histogram');
const { prometheusMetrics, parseOtlpHeaders, resolveOtlpMetricsEndpoint, buildOtlpMetricsPayload, exportOtlp } = require('../src/observability');

test('HTTP latency histogram records cumulative fixed buckets, count and sum', () => {
  const histogram = createHttpLatencyHistogram([50, 100, 250, 1000]);
  [10, 50, 51, 200, 250, 1200].forEach(value => observeHttpLatency(histogram, value));
  assert.deepEqual(snapshotHttpLatencyHistogram(histogram), {
    buckets: [
      { le: '50', count: 2 },
      { le: '100', count: 3 },
      { le: '250', count: 5 },
      { le: '1000', count: 5 },
      { le: '+Inf', count: 6 }
    ],
    count: 6,
    sumMs: 1761
  });
});

test('HTTP latency histogram rejects invalid samples and invalid buckets', () => {
  assert.throws(() => createHttpLatencyHistogram([]), /HTTP_LATENCY_BUCKETS_REQUIRED/);
  const histogram = createHttpLatencyHistogram();
  assert.throws(() => observeHttpLatency(histogram, Number.NaN), /HTTP_LATENCY_SAMPLE_INVALID/);
  assert.throws(() => observeHttpLatency(histogram, -1), /HTTP_LATENCY_SAMPLE_INVALID/);
});

test('Prometheus export emits a valid bounded histogram without dynamic route labels', () => {
  const histogram = createHttpLatencyHistogram([50, 100, 250]);
  [20, 75, 200, 300].forEach(value => observeHttpLatency(histogram, value));
  const output = prometheusMetrics({
    requests: 4,
    errors: 1,
    httpRequestLatency: snapshotHttpLatencyHistogram(histogram)
  });
  assert.ok(output.includes('opscore_http_requests_total{service="opscore"} 4'));
  assert.ok(output.includes('opscore_http_errors_total{service="opscore"} 1'));
  assert.match(output, /# TYPE opscore_http_request_duration_ms histogram/);
  assert.match(output, /opscore_http_request_duration_ms_bucket\{service="opscore",le="50"\} 1/);
  assert.match(output, /opscore_http_request_duration_ms_bucket\{service="opscore",le="100"\} 2/);
  assert.match(output, /opscore_http_request_duration_ms_bucket\{service="opscore",le="\+Inf"\} 4/);
  assert.match(output, /opscore_http_request_duration_ms_sum\{service="opscore"\} 595/);
  assert.match(output, /opscore_http_request_duration_ms_count\{service="opscore"\} 4/);
  assert.doesNotMatch(output, /route=/);
});

test('Prometheus export preserves safe no-histogram compatibility', () => {
  const output = prometheusMetrics({ requests: 0, errors: 0 });
  assert.match(output, /opscore_http_requests_total\{service="opscore"\} 0/);
  assert.doesNotMatch(output, /http_request_duration_ms_bucket/);
});


test('OTLP endpoint selection is explicit and HTTPS-only in production', () => {
  assert.equal(resolveOtlpMetricsEndpoint({ OTEL_EXPORTER_OTLP_ENDPOINT: 'https://collector.example.test' }), 'https://collector.example.test/v1/metrics');
  assert.equal(resolveOtlpMetricsEndpoint({ OTEL_EXPORTER_OTLP_METRICS_ENDPOINT: 'https://collector.example.test/custom/v1/metrics' }), 'https://collector.example.test/custom/v1/metrics');
  assert.equal(resolveOtlpMetricsEndpoint({}), null);
  assert.throws(() => resolveOtlpMetricsEndpoint({ NODE_ENV: 'production', OTEL_EXPORTER_OTLP_ENDPOINT: 'http://collector.example.test' }), /OTLP_ENDPOINT_REQUIRES_HTTPS/);
  assert.throws(() => resolveOtlpMetricsEndpoint({ NODE_ENV: 'production', OTEL_EXPORTER_OTLP_ENDPOINT: 'https://user:password@collector.example.test' }), /OTLP_ENDPOINT_INVALID/);
});

test('OTLP headers are decoded safely and cannot override transport-owned headers', () => {
  assert.deepEqual(parseOtlpHeaders('authorization=Bearer%20abc%3D%3D,x-tenant=ops%2Fcore,content-type=text%2Fplain,host=evil.example'), {
    authorization: 'Bearer abc==',
    'x-tenant': 'ops/core'
  });
});

test('OTLP payload exports counters and non-cumulative histogram bucket deltas', () => {
  const histogram = createHttpLatencyHistogram([50, 100, 250]);
  [20, 75, 200, 300].forEach(value => observeHttpLatency(histogram, value));
  const snapshot = {
    startedAt: '2026-11-29T00:00:00.000Z',
    requests: 4,
    errors: 1,
    httpRequestLatency: snapshotHttpLatencyHistogram(histogram)
  };
  const payload = buildOtlpMetricsPayload(snapshot, Date.parse('2026-11-29T00:01:00.000Z'));
  const metrics = payload.resourceMetrics[0].scopeMetrics[0].metrics;
  const requests = metrics.find(item => item.name === 'opscore_http_requests_total');
  const errors = metrics.find(item => item.name === 'opscore_http_errors_total');
  const latency = metrics.find(item => item.name === 'opscore_http_request_duration_ms');
  assert.equal(requests.sum.dataPoints[0].asInt, '4');
  assert.equal(errors.sum.dataPoints[0].asInt, '1');
  assert.deepEqual(latency.histogram.dataPoints[0].explicitBounds, [50, 100, 250]);
  assert.deepEqual(latency.histogram.dataPoints[0].bucketCounts, ['1', '1', '1', '1']);
  assert.equal(latency.histogram.dataPoints[0].count, '4');
  assert.equal(latency.histogram.dataPoints[0].sum, 595);
});

test('OTLP exporter posts only when configured and never includes raw route or tenant labels', async () => {
  let captured = null;
  const snapshot = {
    startedAt: '2026-11-29T00:00:00.000Z',
    requests: 1,
    errors: 0,
    routes: [{ route: '/api/private/:id', requests: 1, organizationId: 'tenant-secret' }],
    httpRequestLatency: {
      buckets: [{ le: '50', count: 1 }, { le: '+Inf', count: 1 }],
      count: 1,
      sumMs: 10
    }
  };
  const skipped = await exportOtlp(snapshot, { env: {} });
  assert.deepEqual(skipped, { skipped: true, reason: 'OTLP_ENDPOINT_NOT_CONFIGURED' });

  const result = await exportOtlp(snapshot, {
    env: {
      OTEL_EXPORTER_OTLP_ENDPOINT: 'https://collector.example.test',
      OTEL_EXPORTER_OTLP_HEADERS: 'authorization=Bearer%20collector-token'
    },
    fetchImpl: async (url, init) => {
      captured = { url, init, body: JSON.parse(init.body) };
      return { ok: true, status: 200 };
    }
  });
  assert.deepEqual(result, { exported: true, status: 200 });
  assert.equal(captured.url, 'https://collector.example.test/v1/metrics');
  assert.equal(captured.init.headers.authorization, 'Bearer collector-token');
  const serialized = JSON.stringify(captured.body);
  assert.equal(serialized.includes('tenant-secret'), false);
  assert.equal(serialized.includes('/api/private'), false);
});

test('OTLP exporter reports HTTP failure by status code without response body leakage', async () => {
  await assert.rejects(
    exportOtlp({ requests: 0, errors: 0 }, {
      env: { OTEL_EXPORTER_OTLP_ENDPOINT: 'https://collector.example.test' },
      fetchImpl: async () => ({ ok: false, status: 503, text: async () => 'secret response body' })
    }),
    error => error.message === 'OTLP_EXPORT_HTTP_503' && !error.message.includes('secret response body')
  );
});
