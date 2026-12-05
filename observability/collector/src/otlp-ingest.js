'use strict';

// Translates the OTLP/HTTP JSON metrics payload that OpsCore already emits
// (backend/src/observability.js buildOtlpMetricsPayload) into a normalized sample
// the collector can aggregate across instances.

const { IngestError } = require('./aggregator');

const REQUESTS_METRIC = 'opscore_http_requests_total';
const ERRORS_METRIC = 'opscore_http_errors_total';
const LATENCY_METRIC = 'opscore_http_request_duration_ms';

function resourceAttributes(resource) {
  const out = {};
  const list = resource && Array.isArray(resource.attributes) ? resource.attributes : [];
  for (const attribute of list) {
    if (!attribute || !attribute.key) continue;
    const value = attribute.value || {};
    if (typeof value.stringValue === 'string') out[attribute.key] = value.stringValue;
  }
  return out;
}

function dataPointValue(dataPoint) {
  if (!dataPoint) return null;
  if (dataPoint.asInt !== undefined) return Number(dataPoint.asInt);
  if (dataPoint.asDouble !== undefined) return Number(dataPoint.asDouble);
  return null;
}

function nanoToMs(nano) {
  const value = Number(nano);
  if (!Number.isFinite(value) || value <= 0) return 0;
  return Math.floor(value / 1000000);
}

function collectMetrics(payload) {
  const metrics = [];
  const resourceMetrics = payload && Array.isArray(payload.resourceMetrics) ? payload.resourceMetrics : [];
  for (const entry of resourceMetrics) {
    const attributes = resourceAttributes(entry && entry.resource);
    const scopeMetrics = entry && Array.isArray(entry.scopeMetrics) ? entry.scopeMetrics : [];
    for (const scope of scopeMetrics) {
      const list = scope && Array.isArray(scope.metrics) ? scope.metrics : [];
      for (const metric of list) if (metric && metric.name) metrics.push({ attributes: attributes, metric: metric });
    }
  }
  return metrics;
}

function normalizeOtlpMetrics(payload) {
  const entries = collectMetrics(payload);
  if (!entries.length) throw new IngestError('OTLP_PAYLOAD_EMPTY');
  const instanceIds = new Set();
  let startedAtMs = 0;
  let observedAtMs = 0;
  let requests = null;
  let errors = 0;
  let histogram = null;

  for (const entry of entries) {
    const instanceId = entry.attributes['service.instance.id'];
    if (instanceId) instanceIds.add(instanceId);
    const metric = entry.metric;
    if (metric.name === REQUESTS_METRIC || metric.name === ERRORS_METRIC) {
      const points = metric.sum && Array.isArray(metric.sum.dataPoints) ? metric.sum.dataPoints : [];
      for (const point of points) {
        const value = dataPointValue(point);
        if (value === null || !Number.isFinite(value) || value < 0) throw new IngestError('OTLP_COUNTER_INVALID');
        const start = nanoToMs(point.startTimeUnixNano);
        const time = nanoToMs(point.timeUnixNano);
        if (start > startedAtMs) startedAtMs = start;
        if (time > observedAtMs) observedAtMs = time;
        if (metric.name === REQUESTS_METRIC) requests = (requests || 0) + value;
        else errors += value;
      }
      continue;
    }
    if (metric.name === LATENCY_METRIC) {
      const points = metric.histogram && Array.isArray(metric.histogram.dataPoints) ? metric.histogram.dataPoints : [];
      for (const point of points) {
        const bounds = Array.isArray(point.explicitBounds) ? point.explicitBounds.map(Number) : [];
        const counts = Array.isArray(point.bucketCounts) ? point.bucketCounts.map(Number) : [];
        const start = nanoToMs(point.startTimeUnixNano);
        const time = nanoToMs(point.timeUnixNano);
        if (start > startedAtMs) startedAtMs = start;
        if (time > observedAtMs) observedAtMs = time;
        histogram = {
          bounds: bounds,
          counts: counts,
          sum: Number(point.sum),
          count: Number(point.count)
        };
      }
    }
  }

  if (requests === null) throw new IngestError('OTLP_REQUESTS_METRIC_MISSING');
  if (instanceIds.size !== 1) throw new IngestError('OTLP_INSTANCE_ID_REQUIRED');
  if (!startedAtMs) throw new IngestError('OTLP_START_TIME_MISSING');
  if (!observedAtMs) observedAtMs = Date.now();

  return {
    instanceId: [...instanceIds][0],
    startedAtMs: startedAtMs,
    observedAtMs: observedAtMs,
    counters: { requests: requests, errors: errors },
    histogram: histogram
  };
}

module.exports = { normalizeOtlpMetrics: normalizeOtlpMetrics };