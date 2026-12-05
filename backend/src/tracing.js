'use strict';

// Dependency-free distributed tracing for OpsCore: W3C Trace Context propagation,
// bounded in-process span buffer and OTLP/HTTP JSON export. Never throws into a request.

const crypto = require('node:crypto');
const proc = require('node:process');

function runtimeEnv() { return (proc && proc.env) || {}; }

const TRACEPARENT_RE = /^([0-9a-f]{2})-([0-9a-f]{32})-([0-9a-f]{16})-([0-9a-f]{2})$/;
const ZERO_TRACE_ID = '00000000000000000000000000000000';
const ZERO_SPAN_ID = '0000000000000000';
const MAX_SPANS = 512;
const MAX_ROUTE = 128;
const ROUTE_UNSAFE = /[^A-Za-z0-9._~/:@-]/g;
const FLUSH_INTERVAL_MS = 5000;

let spanBuffer = [];
let droppedSpans = 0;
let flushTimer = null;
let lastFlushResult = null;

function randomHex(bytes) { return crypto.randomBytes(bytes).toString('hex'); }

function newTraceId() {
  const id = randomHex(16);
  return id === ZERO_TRACE_ID ? '1'.repeat(32) : id;
}

function newSpanId() {
  const id = randomHex(8);
  return id === ZERO_SPAN_ID ? '1'.repeat(16) : id;
}

function parseTraceparent(value) {
  const match = TRACEPARENT_RE.exec(String(value || '').trim().toLowerCase());
  if (!match) return null;
  if (match[1] === 'ff') return null;
  if (match[2] === ZERO_TRACE_ID || match[3] === ZERO_SPAN_ID) return null;
  return { traceId: match[2], spanId: match[3], sampled: (parseInt(match[4], 16) & 1) === 1 };
}

function formatTraceparent(ctx) {
  return '00-' + ctx.traceId + '-' + ctx.spanId + '-' + (ctx.sampled ? '01' : '00');
}

// Route labels are bounded and sanitized: no query strings, no ids, no personal data.
function normalizeRoute(url) {
  let pathname = String(url || '/');
  const query = pathname.indexOf('?');
  if (query >= 0) pathname = pathname.slice(0, query);
  const hash = pathname.indexOf('#');
  if (hash >= 0) pathname = pathname.slice(0, hash);
  if (!pathname.startsWith('/')) pathname = '/' + pathname;
  return pathname.replace(ROUTE_UNSAFE, '_').slice(0, MAX_ROUTE) || '/';
}

function sampleRate(env) {
  const source = env || runtimeEnv();
  const raw = String(source.OPSC_TRACE_SAMPLE_RATE || '').trim();
  if (!raw) return String(source.NODE_ENV || '').toLowerCase() === 'production' ? 0.1 : 1;
  const value = Number(raw);
  if (!Number.isFinite(value) || value < 0 || value > 1) return 0;
  return value;
}

function shouldSample(traceId, rate) {
  if (rate <= 0) return false;
  if (rate >= 1) return true;
  return parseInt(String(traceId).slice(-8), 16) / 4294967296 < rate;
}

function resolveServiceInstanceId(env) {
  const source = env || runtimeEnv();
  const raw = String(source.OPSC_INSTANCE_ID || source.HOSTNAME || '').trim();
  return raw ? raw.slice(0, 64).replace(/[^A-Za-z0-9._:-]/g, '_') : 'opscore-local';
}

function beginRequestSpan(req, options) {
  const opts = options || {};
  const env = opts.env || runtimeEnv();
  const incoming = parseTraceparent(req && req.headers ? req.headers.traceparent : null);
  const traceId = incoming ? incoming.traceId : newTraceId();
  return {
    traceId: traceId,
    spanId: newSpanId(),
    parentSpanId: incoming ? incoming.spanId : null,
    sampled: incoming ? incoming.sampled : shouldSample(traceId, sampleRate(env)),
    startMs: Number(opts.now) || Date.now(),
    method: String((req && req.method) || 'UNKNOWN').slice(0, 8).toUpperCase(),
    route: normalizeRoute(req && req.url),
    serviceInstanceId: resolveServiceInstanceId(env)
  };
}

function endRequestSpan(span, statusCode, durationMs, env) {
  if (!span || !span.sampled) return null;
  const status = Number(statusCode) || 0;
  const duration = Math.max(0, Number(durationMs) || 0);
  const record = {
    traceId: span.traceId,
    spanId: span.spanId,
    parentSpanId: span.parentSpanId || null,
    name: span.method + ' ' + span.route,
    startMs: span.startMs,
    endMs: span.startMs + duration,
    statusCode: status,
    serviceInstanceId: span.serviceInstanceId || 'opscore-local',
    attributes: { 'http.method': span.method, 'http.route': span.route, 'http.status_code': status }
  };
  spanBuffer.push(record);
  if (spanBuffer.length > MAX_SPANS) {
    droppedSpans += spanBuffer.length - MAX_SPANS;
    spanBuffer = spanBuffer.slice(spanBuffer.length - MAX_SPANS);
  }
  scheduleFlush(env || runtimeEnv());
  return record;
}

function scheduleFlush(env) {
  if (flushTimer || !resolveTracesEndpoint(env)) return;
  flushTimer = setInterval(function () {
    flushSpans({ env: env }).catch(function (error) {
      lastFlushResult = { exported: false, error: String((error && error.message) || 'OTLP_TRACES_FLUSH_FAILED') };
    });
  }, FLUSH_INTERVAL_MS);
  if (typeof flushTimer.unref === 'function') flushTimer.unref();
}

function resolveTracesEndpoint(env) {
  const source = env || runtimeEnv();
  const raw = String(source.OTEL_EXPORTER_OTLP_TRACES_ENDPOINT || source.OTEL_EXPORTER_OTLP_ENDPOINT || '').trim();
  if (!raw) return null;
  let url;
  try { url = new URL(raw); } catch (error) { throw new Error('OTLP_TRACES_ENDPOINT_INVALID'); }
  if (url.username || url.password || url.search || url.hash) throw new Error('OTLP_TRACES_ENDPOINT_INVALID');
  const production = String(source.NODE_ENV || '').toLowerCase() === 'production';
  if (production && url.protocol !== 'https:') throw new Error('OTLP_TRACES_ENDPOINT_REQUIRES_HTTPS');
  if (!production && ['https:', 'http:'].indexOf(url.protocol) < 0) throw new Error('OTLP_TRACES_ENDPOINT_PROTOCOL_INVALID');
  if (!url.pathname || url.pathname === '/') url.pathname = '/v1/traces';
  else if (!url.pathname.endsWith('/v1/traces')) url.pathname = url.pathname.replace(/\/$/, '') + '/v1/traces';
  return url.toString();
}

function toUnixNano(ms) { return String(Math.max(0, Math.floor(Number(ms) * 1000000))); }

function buildOtlpTracePayload(spans, options) {
  const opts = options || {};
  const list = Array.isArray(spans) ? spans : [];
  return {
    resourceSpans: [{
      resource: {
        attributes: [
          { key: 'service.name', value: { stringValue: String(opts.serviceName || 'opscore') } },
          { key: 'service.instance.id', value: { stringValue: String(opts.serviceInstanceId || 'opscore-local') } }
        ]
      },
      scopeSpans: [{
        scope: { name: 'opscore.tracing', version: '1.0.0' },
        spans: list.map(function (span) {
          return {
            traceId: span.traceId,
            spanId: span.spanId,
            parentSpanId: span.parentSpanId || undefined,
            name: String(span.name || 'http').slice(0, 128),
            kind: 2,
            startTimeUnixNano: toUnixNano(span.startMs),
            endTimeUnixNano: toUnixNano(span.endMs),
            attributes: Object.keys(span.attributes || {}).map(function (key) {
              const value = span.attributes[key];
              if (typeof value === 'number') return { key: key, value: { intValue: String(Math.trunc(value)) } };
              return { key: key, value: { stringValue: String(value).slice(0, 128) } };
            }),
            status: { code: Number(span.statusCode) >= 500 ? 2 : 1 }
          };
        })
      }]
    }]
  };
}

function parseOtlpHeaders(raw) {
  const headers = {};
  String(raw || '').split(',').forEach(function (pair) {
    const split = pair.indexOf('=');
    if (split <= 0) return;
    const name = pair.slice(0, split).trim();
    if (!/^[A-Za-z0-9-]{1,64}$/.test(name)) return;
    let value = pair.slice(split + 1).trim();
    try { value = decodeURIComponent(value); } catch (error) { value = String(value); }
    headers[name] = value;
  });
  return headers;
}

async function flushSpans(options) {
  const opts = options || {};
  const env = opts.env || runtimeEnv();
  const fetchImpl = opts.fetchImpl || globalThis.fetch;
  if (!spanBuffer.length) return { skipped: true, reason: 'NO_SPANS' };
  const endpoint = resolveTracesEndpoint(env);
  if (!endpoint) return { skipped: true, reason: 'OTLP_TRACES_ENDPOINT_NOT_CONFIGURED' };
  const batch = spanBuffer.slice();
  const payload = buildOtlpTracePayload(batch, {
    serviceInstanceId: batch[0].serviceInstanceId,
    serviceName: String(env.OTEL_SERVICE_NAME || 'opscore')
  });
  const headers = Object.assign(
    { 'content-type': 'application/json', accept: 'application/json' },
    parseOtlpHeaders(env.OTEL_EXPORTER_OTLP_HEADERS),
    parseOtlpHeaders(env.OTEL_EXPORTER_OTLP_TRACES_HEADERS)
  );
  const timeoutMs = Math.max(1000, Math.min(10000, Number(env.OTEL_EXPORTER_OTLP_TIMEOUT_MS) || 5000));
  let response;
  try {
    response = await fetchImpl(endpoint, {
      method: 'POST',
      headers: headers,
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(timeoutMs)
    });
  } catch (error) {
    lastFlushResult = { exported: false, error: 'OTLP_TRACES_EXPORT_FAILED' };
    throw new Error('OTLP_TRACES_EXPORT_FAILED');
  }
  if (!response || !response.ok) {
    lastFlushResult = { exported: false, error: 'OTLP_TRACES_EXPORT_HTTP_' + (Number(response && response.status) || 0) };
    throw new Error(lastFlushResult.error);
  }
  spanBuffer = spanBuffer.slice(batch.length);
  lastFlushResult = { exported: true, spans: batch.length, status: Number(response.status) || 200 };
  return lastFlushResult;
}

function stats() { return { buffered: spanBuffer.length, dropped: droppedSpans, lastFlush: lastFlushResult }; }

function resetForTests() {
  spanBuffer = [];
  droppedSpans = 0;
  lastFlushResult = null;
  if (flushTimer) { clearInterval(flushTimer); flushTimer = null; }
}

module.exports = {
  parseTraceparent: parseTraceparent,
  formatTraceparent: formatTraceparent,
  normalizeRoute: normalizeRoute,
  sampleRate: sampleRate,
  shouldSample: shouldSample,
  beginRequestSpan: beginRequestSpan,
  endRequestSpan: endRequestSpan,
  resolveTracesEndpoint: resolveTracesEndpoint,
  buildOtlpTracePayload: buildOtlpTracePayload,
  flushSpans: flushSpans,
  stats: stats,
  resetForTests: resetForTests,
  MAX_SPANS: MAX_SPANS
};