'use strict';

const DEFAULT_HTTP_LATENCY_BUCKETS_MS = Object.freeze([50, 100, 250, 500, 1000, 2500, 5000, 10000]);

function createHttpLatencyHistogram(bounds = DEFAULT_HTTP_LATENCY_BUCKETS_MS) {
  const normalized = [...new Set(bounds.map(Number).filter(value => Number.isFinite(value) && value > 0))].sort((a, b) => a - b);
  if (!normalized.length) throw new Error('HTTP_LATENCY_BUCKETS_REQUIRED');
  return {
    bounds: normalized,
    buckets: Object.fromEntries([...normalized.map(value => [String(value), 0]), ['+Inf', 0]]),
    count: 0,
    sumMs: 0
  };
}

function observeHttpLatency(histogram, durationMs) {
  if (!histogram || !Array.isArray(histogram.bounds) || !histogram.buckets) {
    throw new Error('HTTP_LATENCY_HISTOGRAM_INVALID');
  }
  const value = Number(durationMs);
  if (!Number.isFinite(value) || value < 0) throw new Error('HTTP_LATENCY_SAMPLE_INVALID');
  histogram.count += 1;
  histogram.sumMs += value;
  for (const bound of histogram.bounds) {
    if (value <= bound) histogram.buckets[String(bound)] += 1;
  }
  histogram.buckets['+Inf'] += 1;
  return histogram;
}

function snapshotHttpLatencyHistogram(histogram) {
  if (!histogram) return { buckets: [], count: 0, sumMs: 0 };
  return {
    buckets: [...histogram.bounds.map(bound => ({ le: String(bound), count: histogram.buckets[String(bound)] || 0 })),
      { le: '+Inf', count: histogram.buckets['+Inf'] || 0 }],
    count: Number(histogram.count || 0),
    sumMs: Number(histogram.sumMs || 0)
  };
}

module.exports = {
  DEFAULT_HTTP_LATENCY_BUCKETS_MS,
  createHttpLatencyHistogram,
  observeHttpLatency,
  snapshotHttpLatencyHistogram
};
