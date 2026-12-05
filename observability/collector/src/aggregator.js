'use strict';

// Durable multi-instance aggregation for OpsCore runtime metrics.
// OpsCore emits process-local cumulative counters and a cumulative histogram
// (backend/src/observability.js). Serverless instances restart at any time, so the
// collector must detect counter resets per instance and keep a monotonic aggregate.

const DEFAULT_STALE_MS = 90 * 1000;
const DEFAULT_RETENTION_MS = 7 * 24 * 3600 * 1000;

class IngestError extends Error {
  constructor(code) {
    super(code);
    this.name = 'IngestError';
    this.code = code;
  }
}

function assertSample(sample) {
  if (!sample || typeof sample !== 'object') throw new IngestError('SAMPLE_REQUIRED');
  const instanceId = String(sample.instanceId || '').trim();
  if (!/^[A-Za-z0-9._:-]{1,64}$/.test(instanceId)) throw new IngestError('INSTANCE_ID_INVALID');
  const counters = sample.counters || {};
  const requests = Number(counters.requests);
  const errors = Number(counters.errors);
  if (!Number.isFinite(requests) || requests < 0 || !Number.isFinite(errors) || errors < 0) {
    throw new IngestError('COUNTERS_INVALID');
  }
  const startedAtMs = Number(sample.startedAtMs);
  if (!Number.isFinite(startedAtMs) || startedAtMs <= 0) throw new IngestError('STARTED_AT_INVALID');
  let histogram = null;
  if (sample.histogram) {
    const bounds = Array.isArray(sample.histogram.bounds) ? sample.histogram.bounds.map(Number) : null;
    const counts = Array.isArray(sample.histogram.counts) ? sample.histogram.counts.map(Number) : null;
    const sum = Number(sample.histogram.sum);
    const count = Number(sample.histogram.count);
    if (!bounds || !counts || bounds.length + 1 !== counts.length) throw new IngestError('HISTOGRAM_SHAPE_INVALID');
    if (!Number.isFinite(sum) || !Number.isFinite(count) || count < 0 || sum < 0) throw new IngestError('HISTOGRAM_VALUES_INVALID');
    let previous = -1;
    for (const bound of bounds) {
      if (!Number.isFinite(bound) || bound <= previous) throw new IngestError('HISTOGRAM_BOUNDS_INVALID');
      previous = bound;
    }
    let total = 0;
    for (const value of counts) {
      if (!Number.isFinite(value) || value < 0) throw new IngestError('HISTOGRAM_COUNTS_INVALID');
      total += value;
    }
    if (total !== count) throw new IngestError('HISTOGRAM_COUNT_MISMATCH');
    histogram = { bounds: bounds, counts: counts, sum: sum, count: count };
  }
  return {
    instanceId: instanceId,
    startedAtMs: startedAtMs,
    observedAtMs: Number(sample.observedAtMs) || Date.now(),
    counters: { requests: requests, errors: errors },
    histogram: histogram
  };
}

function emptyHistogram(bounds) {
  return {
    bounds: bounds.slice(),
    counts: bounds.map(function () { return 0; }).concat([0]),
    sum: 0,
    count: 0
  };
}

function sameBounds(a, b) {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

function addHistogram(target, source) {
  for (let i = 0; i < source.counts.length; i++) target.counts[i] += source.counts[i];
  target.sum += source.sum;
  target.count += source.count;
  return target;
}

class Aggregator {
  constructor(options) {
    const opts = options || {};
    this.staleAfterMs = Number(opts.staleAfterMs) || DEFAULT_STALE_MS;
    this.retentionMs = Number(opts.retentionMs) || DEFAULT_RETENTION_MS;
    this.now = opts.now || function () { return Date.now(); };
    this.instances = new Map();
    this.ingestTotal = 0;
    this.rejectedTotal = 0;
    this.resetsTotal = 0;
    this.prunedTotal = 0;
    this.lastIngestMs = 0;
  }

  _empty(instanceId, sample) {
    return {
      instanceId: instanceId,
      startedAtMs: sample.startedAtMs,
      lastSeenMs: this.now(),
      counters: { requests: sample.counters.requests, errors: sample.counters.errors },
      counterOffsets: { requests: 0, errors: 0 },
      histogram: sample.histogram ? {
        bounds: sample.histogram.bounds.slice(),
        counts: sample.histogram.counts.slice(),
        sum: sample.histogram.sum,
        count: sample.histogram.count
      } : null,
      histogramOffset: sample.histogram ? emptyHistogram(sample.histogram.bounds) : null
    };
  }

  ingest(rawSample) {
    let sample;
    try {
      sample = assertSample(rawSample);
    } catch (error) {
      this.rejectedTotal++;
      throw error;
    }
    const existing = this.instances.get(sample.instanceId);
    if (!existing) {
      this.instances.set(sample.instanceId, this._empty(sample.instanceId, sample));
      this.ingestTotal++;
      this.lastIngestMs = this.now();
      return { reset: false, created: true };
    }
    if (existing.histogram && sample.histogram && !sameBounds(existing.histogram.bounds, sample.histogram.bounds)) {
      this.rejectedTotal++;
      throw new IngestError('HISTOGRAM_BOUNDS_DRIFT');
    }
    const countersWentBack = sample.counters.requests < existing.counters.requests
      || sample.counters.errors < existing.counters.errors;
    const histogramWentBack = existing.histogram && (!sample.histogram || sample.histogram.count < existing.histogram.count);
    const restarted = sample.startedAtMs > existing.startedAtMs || countersWentBack || histogramWentBack;

    if (restarted) {
      existing.counterOffsets.requests += existing.counters.requests;
      existing.counterOffsets.errors += existing.counters.errors;
      if (existing.histogram && existing.histogramOffset) addHistogram(existing.histogramOffset, existing.histogram);
      existing.startedAtMs = sample.startedAtMs;
      this.resetsTotal++;
    }
    existing.counters = { requests: sample.counters.requests, errors: sample.counters.errors };
    if (sample.histogram) {
      existing.histogram = {
        bounds: sample.histogram.bounds.slice(),
        counts: sample.histogram.counts.slice(),
        sum: sample.histogram.sum,
        count: sample.histogram.count
      };
      if (!existing.histogramOffset) existing.histogramOffset = emptyHistogram(sample.histogram.bounds);
    }
    existing.lastSeenMs = this.now();
    this.ingestTotal++;
    this.lastIngestMs = existing.lastSeenMs;
    return { reset: restarted, created: false };
  }

  prune() {
    const cutoff = this.now() - this.retentionMs;
    let removed = 0;
    for (const [id, entry] of this.instances) {
      if (entry.lastSeenMs < cutoff) {
        this.instances.delete(id);
        removed++;
      }
    }
    this.prunedTotal += removed;
    return removed;
  }

  snapshot() {
    const nowMs = this.now();
    let requests = 0;
    let errors = 0;
    let histogram = null;
    let staleInstances = 0;
    let activeInstances = 0;
    for (const entry of this.instances.values()) {
      const stale = nowMs - entry.lastSeenMs > this.staleAfterMs;
      if (stale) staleInstances++;
      else activeInstances++;
      requests += entry.counterOffsets.requests + entry.counters.requests;
      errors += entry.counterOffsets.errors + entry.counters.errors;
      if (entry.histogram) {
        if (!histogram) histogram = emptyHistogram(entry.histogram.bounds);
        addHistogram(histogram, entry.histogram);
        if (entry.histogramOffset) addHistogram(histogram, entry.histogramOffset);
      }
    }
    return {
      counters: { requests: requests, errors: errors },
      histogram: histogram,
      instances: activeInstances,
      staleInstances: staleInstances,
      trackedInstances: this.instances.size,
      lastIngestMs: this.lastIngestMs,
      ingestTotal: this.ingestTotal,
      rejectedTotal: this.rejectedTotal,
      resetsTotal: this.resetsTotal,
      prunedTotal: this.prunedTotal
    };
  }

  toJSON() {
    return {
      schemaVersion: 'opscore.metrics-collector.v1',
      instances: [...this.instances.values()],
      ingestTotal: this.ingestTotal,
      rejectedTotal: this.rejectedTotal,
      resetsTotal: this.resetsTotal,
      prunedTotal: this.prunedTotal,
      lastIngestMs: this.lastIngestMs
    };
  }

  restore(state) {
    if (!state || !Array.isArray(state.instances)) return 0;
    for (const entry of state.instances) {
      if (!entry || !entry.instanceId) continue;
      this.instances.set(entry.instanceId, entry);
    }
    this.ingestTotal = Number(state.ingestTotal) || 0;
    this.rejectedTotal = Number(state.rejectedTotal) || 0;
    this.resetsTotal = Number(state.resetsTotal) || 0;
    this.prunedTotal = Number(state.prunedTotal) || 0;
    this.lastIngestMs = Number(state.lastIngestMs) || 0;
    return this.instances.size;
  }
}

module.exports = { Aggregator: Aggregator, IngestError: IngestError, DEFAULT_STALE_MS: DEFAULT_STALE_MS, DEFAULT_RETENTION_MS: DEFAULT_RETENTION_MS };