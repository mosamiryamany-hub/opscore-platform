'use strict';

const SENSITIVE_KEY = /(?:password|passwd|secret|token|authorization|api[_-]?key|card|pan|cvv|ssn|national[_-]?id|iban|email|phone|mobile|bearer|sql|query|password_hash|coordinates?|latitude|longitude|geopoint|geolocation|geojson|geometry)/i;
const EMAIL_RE = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
// Phone candidates exclude dots so IPv4 addresses and version strings are not redacted.
// A candidate is only treated as a phone number when it carries at least 10 digits.
const PHONE_RE = /\+?\d[\d\s\-()]{7,}\d/g;
const redactPhone = (m) => (m.replace(/\D/g, '').length >= 10 ? '[REDACTED_PHONE]' : m);
const JWT_RE = /eyJ[a-zA-Z0-9_-]+\.[a-zA-Z0-9_-]+\.[a-zA-Z0-9_-]+/g;
const BEARER_RE = /Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi;

function secretValuePatterns() {
  // Runtime secrets that must never appear in logs/errors when present in process.env.
  // Values are treated as opaque substrings (hex/base64); never logged themselves.
  const keys = [
    'OPSC_TENANT_CONTEXT_HMAC_KEY',
    'OPSC_BACKUP_ENCRYPTION_KEY',
    'OPSC_TOKEN_FP_KEY',
    'DATABASE_URL',
    'OPSC_DATABASE_URL'
  ];
  const out = [];
  for (const key of keys) {
    const value = String(process.env[key] || '').trim();
    if (value.length >= 16) out.push(value);
  }
  return out;
}

function redactString(s) {
  let text = String(s);
  for (const secret of secretValuePatterns()) {
    if (!secret) continue;
    // Split-safe replace for long random secrets without RegExp metachar risk.
    if (text.includes(secret)) text = text.split(secret).join('[REDACTED_SECRET]');
  }
  return text
    .replace(JWT_RE, '[REDACTED_JWT]')
    .replace(BEARER_RE, 'Bearer [REDACTED]')
    .replace(EMAIL_RE, '[REDACTED_EMAIL]')
    .replace(PHONE_RE, redactPhone)
    .replace(/[\r\n\t]+/g, ' ')
    .slice(0, 256);
}

function redactSensitive(value) {
  if (value instanceof Error) {
    return { name: String(value.name || 'Error').slice(0, 80), message: redactString(value.message || '') };
  }
  if (typeof value === 'string') return redactString(value);
  if (value === null || typeof value === 'number' || typeof value === 'boolean') return value;
  if (Array.isArray(value)) return value.map((v) => redactSensitive(v));
  if (typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      if (SENSITIVE_KEY.test(k)) out[k] = '[REDACTED]';
      else out[k] = redactSensitive(v);
    }
    return out;
  }
  try { return redactSensitive(JSON.parse(JSON.stringify(value))); } catch { return '[unserializable]'; }
}

function isProduction() {
  return String(process.env.NODE_ENV || '').toLowerCase() === 'production'
    || String(process.env.OPSC_STRICT_TELEMETRY || '').toLowerCase() === 'true';
}

/** Production boundary: only neutral codes / ids / hashes — never live SQL or PII. */
function productionBoundary(fields = {}) {
  const out = {};
  const allow = /^(?:code|errorCode|status|organizationId|correlationId|durationMs|count|route|method|gateway|sector|hash|eventHash|chainHash|resourceType|resourceId)$/i;
  for (const [key, value] of Object.entries(fields || {})) {
    if (!allow.test(key)) continue;
    if (typeof value === 'string') out[key] = redactString(value).slice(0, 128);
    else if (typeof value === 'number' || typeof value === 'boolean' || value === null) out[key] = value;
  }
  return out;
}

function write(level, event, fields = {}) {
  const record = {
    timestamp: new Date().toISOString(),
    level,
    event: redactString(event)
  };
  const payload = isProduction() ? productionBoundary(fields) : redactSensitive(fields);
  for (const [key, value] of Object.entries(payload || {})) record[key] = value;
  const stream = level === 'warn' ? process.stderr : process.stdout;
  stream.write(JSON.stringify(record) + '\n');
}

function warn(event, fields = {}) { write('warn', event, fields); }
function info(event, fields = {}) { write('info', event, fields); }

function prometheusMetrics(snapshot, service = 'opscore') {
  const esc = v => String(v).replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, ' ');
  const lines = [
    '# HELP opscore_http_requests_total Total HTTP requests observed by the process.',
    '# TYPE opscore_http_requests_total counter',
    `opscore_http_requests_total{service="${esc(service)}"} ${Number(snapshot && snapshot.requests) || 0}`,
    '# HELP opscore_http_errors_total HTTP 5xx responses observed by the process.',
    '# TYPE opscore_http_errors_total counter',
    `opscore_http_errors_total{service="${esc(service)}"} ${Number(snapshot && snapshot.errors) || 0}`
  ];
  if (snapshot && typeof snapshot === 'object') {
    for (const [k, v] of Object.entries(snapshot)) {
      if (k === 'requests' || k === 'errors' || k === 'httpRequestLatency') continue;
      if (typeof v === 'number' && Number.isFinite(v)) {
        lines.push(`# TYPE opscore_${k} gauge`);
        lines.push(`opscore_${k}{service="${esc(service)}"} ${v}`);
      }
    }
  }

  const latency = snapshot?.httpRequestLatency;
  if (latency && Array.isArray(latency.buckets) && Number.isFinite(Number(latency.count)) && Number.isFinite(Number(latency.sumMs))) {
    lines.push('# HELP opscore_http_request_duration_ms HTTP request duration in milliseconds; process-local histogram.');
    lines.push('# TYPE opscore_http_request_duration_ms histogram');
    let previous = -1;
    for (const bucket of latency.buckets) {
      const le = String(bucket.le);
      const count = Number(bucket.count);
      if (!Number.isFinite(count) || count < previous || count > Number(latency.count)) continue;
      if (le !== '+Inf' && !/^\d+(?:\.\d+)?$/.test(le)) continue;
      previous = count;
      lines.push(`opscore_http_request_duration_ms_bucket{service="${esc(service)}",le="${esc(le)}"} ${count}`);
    }
    lines.push(`opscore_http_request_duration_ms_sum{service="${esc(service)}"} ${Number(latency.sumMs)}`);
    lines.push(`opscore_http_request_duration_ms_count{service="${esc(service)}"} ${Number(latency.count)}`);
  }
  return lines.join('\n') + '\n';
}


function parseOtlpHeaders(raw = '') {
  const headers = {};
  for (const pair of String(raw || '').split(',')) {
    const split = pair.indexOf('=');
    if (split <= 0) continue;
    const name = pair.slice(0, split).trim();
    const rawValue = pair.slice(split + 1).trim();
    if (!/^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/.test(name)) continue;
    const lowerName = name.toLowerCase();
    if (['content-type', 'content-length', 'host', 'connection'].includes(lowerName)) continue;
    let value;
    try { value = decodeURIComponent(rawValue); } catch { value = rawValue; }
    headers[name] = value;
  }
  return headers;
}

function resolveOtlpMetricsEndpoint(env = process.env) {
  const raw = String(env.OTEL_EXPORTER_OTLP_METRICS_ENDPOINT || env.OTEL_EXPORTER_OTLP_ENDPOINT || '').trim();
  if (!raw) return null;
  let url;
  try { url = new URL(raw); } catch { throw new Error('OTLP_ENDPOINT_INVALID'); }
  if (url.username || url.password || url.search || url.hash) throw new Error('OTLP_ENDPOINT_INVALID');
  const production = String(env.NODE_ENV || '').toLowerCase() === 'production';
  if (production && url.protocol !== 'https:') throw new Error('OTLP_ENDPOINT_REQUIRES_HTTPS');
  if (!production && !['https:', 'http:'].includes(url.protocol)) throw new Error('OTLP_ENDPOINT_PROTOCOL_INVALID');
  if (url.pathname === '/' || url.pathname === '') url.pathname = '/v1/metrics';
  else if (!url.pathname.endsWith('/v1/metrics')) url.pathname = url.pathname.replace(/\/$/, '') + '/v1/metrics';
  return url.toString();
}

function buildOtlpMetricsPayload(snapshot, nowMs = Date.now()) {
  const endTimeUnixNano = String(Math.max(0, Math.floor(Number(nowMs) * 1000000)));
  const parsedStart = Date.parse(snapshot?.startedAt || '');
  const startTimeUnixNano = String(Math.max(0, Math.floor((Number.isFinite(parsedStart) ? parsedStart : nowMs) * 1000000)));
  const attributes = [{ key: 'service.name', value: { stringValue: 'opscore' } }];
  const metric = (name, unit, count, isMonotonic = true) => ({
    name,
    unit,
    sum: {
      dataPoints: [{
        attributes,
        startTimeUnixNano,
        timeUnixNano: endTimeUnixNano,
        asInt: String(Math.max(0, Math.floor(Number(count) || 0)))
      }],
      aggregationTemporality: 2,
      isMonotonic
    }
  });
  const metrics = [
    metric('opscore_http_requests_total', '{request}', snapshot?.requests),
    metric('opscore_http_errors_total', '{request}', snapshot?.errors)
  ];
  const latency = snapshot?.httpRequestLatency;
  if (latency && Array.isArray(latency.buckets) && Number.isFinite(Number(latency.count)) && Number.isFinite(Number(latency.sumMs))) {
    const bounds = [];
    const bucketCounts = [];
    let previousCumulative = 0;
    for (const bucket of latency.buckets) {
      const le = String(bucket.le);
      const cumulative = Number(bucket.count);
      if (!Number.isFinite(cumulative) || cumulative < previousCumulative || cumulative > Number(latency.count)) {
        throw new Error('OTLP_HISTOGRAM_BUCKETS_INVALID');
      }
      if (le === '+Inf') {
        bucketCounts.push(cumulative - previousCumulative);
      } else {
        const bound = Number(le);
        if (!Number.isFinite(bound) || bound < 0 || (bounds.length && bound <= bounds[bounds.length - 1])) {
          throw new Error('OTLP_HISTOGRAM_BOUNDS_INVALID');
        }
        bounds.push(bound);
        bucketCounts.push(cumulative - previousCumulative);
      }
      previousCumulative = cumulative;
    }
    if (previousCumulative !== Number(latency.count) || bucketCounts.length !== bounds.length + 1) {
      throw new Error('OTLP_HISTOGRAM_COUNT_MISMATCH');
    }
    metrics.push({
      name: 'opscore_http_request_duration_ms',
      unit: 'ms',
      histogram: {
        dataPoints: [{
          attributes,
          startTimeUnixNano,
          timeUnixNano: endTimeUnixNano,
          count: String(Math.max(0, Math.floor(Number(latency.count)))),
          sum: Number(latency.sumMs),
          explicitBounds: bounds,
          bucketCounts: bucketCounts.map(value => String(value))
        }],
        aggregationTemporality: 2
      }
    });
  }
  return {
    resourceMetrics: [{
      resource: { attributes },
      scopeMetrics: [{ scope: { name: 'opscore' }, metrics }]
    }]
  };
}

async function exportOtlp(snapshot, options = {}) {
  const env = options.env || process.env;
  const endpoint = resolveOtlpMetricsEndpoint(env);
  if (!endpoint) return { skipped: true, reason: 'OTLP_ENDPOINT_NOT_CONFIGURED' };
  const fetchImpl = options.fetchImpl || globalThis.fetch;
  if (typeof fetchImpl !== 'function') throw new Error('OTLP_FETCH_UNAVAILABLE');
  const headers = {
    'content-type': 'application/json',
    accept: 'application/json',
    ...parseOtlpHeaders(env.OTEL_EXPORTER_OTLP_HEADERS),
    ...parseOtlpHeaders(env.OTEL_EXPORTER_OTLP_METRICS_HEADERS)
  };
  const timeoutMs = Math.max(1000, Math.min(10000, Number(env.OTEL_EXPORTER_OTLP_TIMEOUT_MS) || 5000));
  const response = await fetchImpl(endpoint, {
    method: 'POST',
    headers,
    body: JSON.stringify(buildOtlpMetricsPayload(snapshot)),
    signal: AbortSignal.timeout(timeoutMs)
  });
  if (!response || !response.ok) {
    const status = Number(response?.status) || 0;
    throw new Error('OTLP_EXPORT_HTTP_' + status);
  }
  return { exported: true, status: Number(response.status) || 200 };
}

module.exports = { warn, info, prometheusMetrics, parseOtlpHeaders, resolveOtlpMetricsEndpoint, buildOtlpMetricsPayload, exportOtlp, redactSensitive, redactString, productionBoundary, isProduction };
