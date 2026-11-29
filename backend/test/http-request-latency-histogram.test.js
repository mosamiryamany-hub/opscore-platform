'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {
  createHttpLatencyHistogram,
  observeHttpLatency,
  snapshotHttpLatencyHistogram
} = require('../src/request-latency-histogram');
const { prometheusMetrics } = require('../src/observability');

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
  assert.match(output, /opscore_http_requests_total\\{service="opscore"\\} 4/);
  assert.match(output, /opscore_http_errors_total\\{service="opscore"\\} 1/);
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
