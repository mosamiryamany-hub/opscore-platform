'use strict';

const test = require('node:test');
const assert = require('node:assert');
const tracing = require('../src/tracing');

test('traceparent round-trips and rejects malformed values', function () {
  const ctx = { traceId: 'a'.repeat(32), spanId: 'b'.repeat(16), sampled: true };
  assert.strictEqual(tracing.formatTraceparent(ctx), '00-' + 'a'.repeat(32) + '-' + 'b'.repeat(16) + '-01');
  assert.deepStrictEqual(tracing.parseTraceparent(tracing.formatTraceparent(ctx)), {
    traceId: 'a'.repeat(32),
    spanId: 'b'.repeat(16),
    sampled: true
  });
  assert.strictEqual(tracing.parseTraceparent('00-' + '0'.repeat(32) + '-' + 'b'.repeat(16) + '-01'), null);
  assert.strictEqual(tracing.parseTraceparent('ff-' + 'a'.repeat(32) + '-' + 'b'.repeat(16) + '-01'), null);
  assert.strictEqual(tracing.parseTraceparent('garbage'), null);
  assert.strictEqual(tracing.parseTraceparent('00-abc-def-01'), null);
});

test('route normalization drops query strings and unsafe characters', function () {
  assert.strictEqual(tracing.normalizeRoute('/api/health?probe=1'), '/api/health');
  assert.strictEqual(tracing.normalizeRoute('/api/v1/orders/123#frag'), '/api/v1/orders/123');
  assert.strictEqual(tracing.normalizeRoute('api/health'), '/api/health');
  assert.strictEqual(tracing.normalizeRoute('/api/x?email=a@b.c'), '/api/x');
  assert.ok(tracing.normalizeRoute('/' + 'a'.repeat(400)).length <= 128);
  assert.strictEqual(tracing.normalizeRoute(''), '/');
});

test('sampler honours rate bounds and is deterministic per trace id', function () {
  assert.strictEqual(tracing.shouldSample('a'.repeat(32), 0), false);
  assert.strictEqual(tracing.shouldSample('a'.repeat(32), 1), true);
  assert.strictEqual(tracing.shouldSample('0'.repeat(24) + '00000001', 0.5), true);
  assert.strictEqual(tracing.shouldSample('0'.repeat(24) + 'ffffffff', 0.5), false);
  assert.strictEqual(tracing.sampleRate({ OPSC_TRACE_SAMPLE_RATE: '2' }), 0);
  assert.strictEqual(tracing.sampleRate({ OPSC_TRACE_SAMPLE_RATE: '0.25' }), 0.25);
  assert.strictEqual(tracing.sampleRate({ NODE_ENV: 'production' }), 0.1);
});

test('incoming trace context is propagated as the parent span', function () {
  tracing.resetForTests();
  const span = tracing.beginRequestSpan({
    method: 'get',
    url: '/api/health?probe=1',
    headers: { traceparent: '00-' + 'c'.repeat(32) + '-' + 'd'.repeat(16) + '-01' }
  }, { env: {}, now: 1000 });
  assert.strictEqual(span.traceId, 'c'.repeat(32));
  assert.strictEqual(span.parentSpanId, 'd'.repeat(16));
  assert.strictEqual(span.sampled, true);
  assert.strictEqual(span.route, '/api/health');
  assert.strictEqual(span.method, 'GET');
  const record = tracing.endRequestSpan(span, 503, 42, {});
  assert.strictEqual(record.statusCode, 503);
  assert.strictEqual(record.endMs, 1042);
  assert.strictEqual(record.name, 'GET /api/health');
  assert.strictEqual(tracing.stats().buffered, 1);
  tracing.resetForTests();
});

test('unsampled requests never buffer spans', function () {
  tracing.resetForTests();
  const span = tracing.beginRequestSpan({ method: 'GET', url: '/x', headers: {} }, { env: { OPSC_TRACE_SAMPLE_RATE: '0' } });
  assert.strictEqual(span.sampled, false);
  assert.strictEqual(tracing.endRequestSpan(span, 200, 5, {}), null);
  assert.strictEqual(tracing.stats().buffered, 0);
});

test('span buffer is bounded and reports drops', function () {
  tracing.resetForTests();
  const env = { OPSC_TRACE_SAMPLE_RATE: '1' };
  for (let i = 0; i < tracing.MAX_SPANS + 20; i++) {
    const span = tracing.beginRequestSpan({ method: 'GET', url: '/load', headers: {} }, { env: env });
    tracing.endRequestSpan(span, 200, 1, env);
  }
  const stats = tracing.stats();
  assert.strictEqual(stats.buffered, tracing.MAX_SPANS);
  assert.strictEqual(stats.dropped, 20);
  tracing.resetForTests();
});

test('OTLP trace payload carries ids, timing and error status', function () {
  const payload = tracing.buildOtlpTracePayload([{
    traceId: 'e'.repeat(32),
    spanId: 'f'.repeat(16),
    parentSpanId: null,
    name: 'POST /api/v1/x',
    startMs: 1000,
    endMs: 1075,
    statusCode: 500,
    serviceInstanceId: 'inst-1',
    attributes: { 'http.method': 'POST', 'http.route': '/api/v1/x', 'http.status_code': 500 }
  }], { serviceInstanceId: 'inst-1', serviceName: 'opscore' });
  const resourceSpan = payload.resourceSpans[0];
  assert.strictEqual(resourceSpan.resource.attributes[0].value.stringValue, 'opscore');
  const span = resourceSpan.scopeSpans[0].spans[0];
  assert.strictEqual(span.traceId, 'e'.repeat(32));
  assert.strictEqual(span.startTimeUnixNano, '1000000000');
  assert.strictEqual(span.endTimeUnixNano, '1075000000');
  assert.strictEqual(span.status.code, 2);
  assert.strictEqual(span.attributes[2].value.intValue, '500');
});

test('traces endpoint resolution enforces https in production', function () {
  assert.strictEqual(tracing.resolveTracesEndpoint({}), null);
  assert.strictEqual(
    tracing.resolveTracesEndpoint({ OTEL_EXPORTER_OTLP_ENDPOINT: 'http://collector:4318' }),
    'http://collector:4318/v1/traces'
  );
  assert.throws(function () {
    tracing.resolveTracesEndpoint({ OTEL_EXPORTER_OTLP_ENDPOINT: 'http://collector:4318', NODE_ENV: 'production' });
  }, /OTLP_TRACES_ENDPOINT_REQUIRES_HTTPS/);
  assert.throws(function () {
    tracing.resolveTracesEndpoint({ OTEL_EXPORTER_OTLP_TRACES_ENDPOINT: 'https://user:pass@collector/v1/traces' });
  }, /OTLP_TRACES_ENDPOINT_INVALID/);
});

test('flush exports buffered spans once and clears them', async function () {
  tracing.resetForTests();
  const env = { OPSC_TRACE_SAMPLE_RATE: '1', OTEL_EXPORTER_OTLP_ENDPOINT: 'https://collector.example' };
  const span = tracing.beginRequestSpan({ method: 'GET', url: '/flush', headers: {} }, { env: env });
  tracing.endRequestSpan(span, 200, 3, env);
  const calls = [];
  const result = await tracing.flushSpans({
    env: env,
    fetchImpl: async function (url, init) {
      calls.push({ url: url, body: JSON.parse(init.body) });
      return { ok: true, status: 200 };
    }
  });
  assert.strictEqual(result.exported, true);
  assert.strictEqual(result.spans, 1);
  assert.strictEqual(calls[0].url, 'https://collector.example/v1/traces');
  assert.strictEqual(calls[0].body.resourceSpans[0].scopeSpans[0].spans[0].name, 'GET /flush');
  assert.strictEqual(tracing.stats().buffered, 0);
  const empty = await tracing.flushSpans({ env: env, fetchImpl: async function () { throw new Error('not expected'); } });
  assert.deepStrictEqual(empty, { skipped: true, reason: 'NO_SPANS' });
});

test('flush keeps spans when the collector rejects them', async function () {
  tracing.resetForTests();
  const env = { OPSC_TRACE_SAMPLE_RATE: '1', OTEL_EXPORTER_OTLP_ENDPOINT: 'https://collector.example' };
  const span = tracing.beginRequestSpan({ method: 'GET', url: '/retry', headers: {} }, { env: env });
  tracing.endRequestSpan(span, 200, 1, env);
  await assert.rejects(function () {
    return tracing.flushSpans({ env: env, fetchImpl: async function () { return { ok: false, status: 502 }; } });
  }, /OTLP_TRACES_EXPORT_HTTP_502/);
  assert.strictEqual(tracing.stats().buffered, 1);
  tracing.resetForTests();
});