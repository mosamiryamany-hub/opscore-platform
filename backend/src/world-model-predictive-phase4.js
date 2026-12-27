'use strict';

/**
 * OpsCore Phase 4 — Predictive Intelligence (ADVISORY ONLY) over the Phase 3 world model.
 *
 * Read-only projection: every feature is derived from rows that already exist in the
 * organization-scoped authoritative tables (assets, asset_events, work_orders) and only
 * rows observed at or before the explicit `asOf` cutoff are used, so no future
 * information can leak into a forecast or into a backtest observation.
 *
 * The module has NO write path: no INSERT/UPDATE/DELETE, no migration, no worker, no
 * scheduler and no route that executes a recommendation. Recommendations are emitted
 * with policy ADVISORY_ONLY, autoExecute=false, requiresHumanApproval=true.
 */

const crypto = require('node:crypto');
const { requireRole } = require('./rbac');

const SCHEMA_VERSION = 'opscore.world-model.predictive.v4';
const EVALUATION_SCHEMA_VERSION = 'opscore.world-model.predictive-evaluation.v4';
const SIMULATION_SCHEMA_VERSION = 'opscore.world-model.predictive-simulation.v4';
const RECOMMENDATION_SCHEMA_VERSION = 'opscore.world-model.predictive-recommendations.v4';
const MODEL_VERSION = 'opscore.world-model.predictive.heuristic.v1';

const DAY_MS = 86400000;
const ASSET_LIMIT = 2000;
const EVENT_LIMIT = 20000;
const WORK_ORDER_LIMIT = 10000;
const MAX_CUTOFFS = 24;
const MAX_OBSERVATIONS_RETURNED = 200;
const OPEN_WORK_ORDER_STATUSES = new Set(['open', 'in_progress', 'blocked']);

const POLICY = Object.freeze({
  mode: 'ADVISORY_ONLY',
  autoExecute: false,
  executesActions: false,
  writesToDatabase: false,
  requiresHumanApproval: true,
  mutationEndpoints: Object.freeze([]),
  note:
    'Forecasts and recommendations are advisory only. Nothing in this module schedules, approves or executes maintenance work.'
});

const MODEL = Object.freeze({
  version: MODEL_VERSION,
  horizonDaysDefault: 30,
  horizonDaysMax: 180,
  weights: Object.freeze({
    intercept: -2.2,
    failures90: 1.35,
    services90: 0.35,
    inspections90: -0.3,
    openWorkOrders: 0.18,
    overdueWorkOrders: 0.45,
    ageYears: 0.12,
    lastFailureRecency: 0.55,
    inspectionOverdue: 0.4
  }),
  featureCaps: Object.freeze({
    failures90: 6,
    services90: 10,
    inspections90: 10,
    openWorkOrders: 10,
    overdueWorkOrders: 10,
    ageYears: 30
  }),
  bands: Object.freeze({ high: 0.6, elevated: 0.3 }),
  intervention: Object.freeze({ highRelativeRiskReduction: 0.45, elevatedRelativeRiskReduction: 0.25 })
});

function toMs(value) {
  if (value instanceof Date) return value.getTime();
  if (typeof value === 'number') return Number.isFinite(value) ? value : NaN;
  if (value === undefined || value === null || value === '') return NaN;
  const parsed = Date.parse(String(value));
  return Number.isFinite(parsed) ? parsed : NaN;
}

function clampInt(raw, fallback, min, max) {
  const n = Number(raw);
  if (!Number.isInteger(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function clampRatio(raw, fallback) {
  const n = Number(raw);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(1, Math.max(0, n));
}

function round4(n) {
  return Math.round(Number(n) * 10000) / 10000;
}

function round6(n) {
  return Math.round(Number(n) * 1000000) / 1000000;
}

function sha256Hex(text) {
  return crypto.createHash('sha256').update(text, 'utf8').digest('hex');
}

function canonicalStringify(value) {
  if (value === null) return 'null';
  if (Array.isArray(value)) return '[' + value.map((item) => canonicalStringify(item)).join(',') + ']';
  if (typeof value === 'object') {
    const keys = Object.keys(value).filter((k) => value[k] !== undefined).sort((a, b) => String(a).localeCompare(String(b)));
    return '{' + keys.map((k) => JSON.stringify(k) + ':' + canonicalStringify(value[k])).join(',') + '}';
  }
  return JSON.stringify(value);
}

function safeAll(db, sql, params) {
  try {
    return db.prepare(sql).all(...params);
  } catch {
    return [];
  }
}

function requireTenant(ctx) {
  const organizationId = ctx && ctx.organizationId ? String(ctx.organizationId) : '';
  if (!organizationId) throw new Error('TENANT_CONTEXT_REQUIRED');
  return organizationId;
}

function resolveAsOf(raw) {
  const ms = toMs(raw);
  return Number.isFinite(ms) ? ms : Date.now();
}

function loadDataset(db, organizationId) {
  const assets = safeAll(
    db,
    'SELECT id,name,asset_type,status,site_id,created_at FROM assets WHERE organization_id=? ORDER BY id LIMIT ?',
    [organizationId, ASSET_LIMIT]
  );
  const eventsRaw = safeAll(
    db,
    'SELECT id,asset_id,event_type,work_order_id,occurred_at FROM asset_events WHERE organization_id=? ORDER BY id LIMIT ?',
    [organizationId, EVENT_LIMIT]
  );
  const workOrdersRaw = safeAll(
    db,
    'SELECT id,status,priority,asset_id,created_at,due_at FROM work_orders WHERE organization_id=? AND asset_id IS NOT NULL ORDER BY id LIMIT ?',
    [organizationId, WORK_ORDER_LIMIT]
  );

  const events = eventsRaw
    .map((e) => ({
      id: String(e.id),
      assetId: String(e.asset_id),
      eventType: String(e.event_type || ''),
      atMs: toMs(e.occurred_at)
    }))
    .filter((e) => Number.isFinite(e.atMs));

  const workOrders = workOrdersRaw
    .map((w) => ({
      id: String(w.id),
      assetId: String(w.asset_id),
      status: String(w.status || ''),
      priority: String(w.priority || ''),
      createdAtMs: toMs(w.created_at),
      dueAtMs: toMs(w.due_at)
    }))
    .filter((w) => Number.isFinite(w.createdAtMs));

  const eventsByAsset = new Map();
  for (const e of events) {
    if (!eventsByAsset.has(e.assetId)) eventsByAsset.set(e.assetId, []);
    eventsByAsset.get(e.assetId).push(e);
  }
  const workOrdersByAsset = new Map();
  for (const w of workOrders) {
    if (!workOrdersByAsset.has(w.assetId)) workOrdersByAsset.set(w.assetId, []);
    workOrdersByAsset.get(w.assetId).push(w);
  }

  return { assets, events, workOrders, eventsByAsset, workOrdersByAsset };
}

function buildForecast(dataset, organizationId, asOfMs, horizonDays, limit) {
  const forecasts = [];
  const assets = dataset.assets.slice(0, limit);
  const caps = MODEL.featureCaps;
  const w = MODEL.weights;

  for (const asset of assets) {
    const assetId = String(asset.id);
    const assetEvents = (dataset.eventsByAsset.get(assetId) || []).filter((e) => e.atMs <= asOfMs);
    const assetWorkOrders = (dataset.workOrdersByAsset.get(assetId) || []).filter((wo) => wo.createdAtMs <= asOfMs);

    const failures = assetEvents.filter((e) => e.eventType === 'failure');
    const failures90 = failures.filter((e) => asOfMs - e.atMs <= 90 * DAY_MS).length;
    const services90 = assetEvents.filter(
      (e) => (e.eventType === 'service' || e.eventType === 'repair') && asOfMs - e.atMs <= 90 * DAY_MS
    ).length;
    const inspections = assetEvents.filter((e) => e.eventType === 'inspection');
    const inspections90 = inspections.filter((e) => asOfMs - e.atMs <= 90 * DAY_MS).length;
    const lastFailureAtMs = failures.length ? Math.max(...failures.map((e) => e.atMs)) : null;
    const lastInspectionAtMs = inspections.length ? Math.max(...inspections.map((e) => e.atMs)) : null;

    const openWorkOrders = assetWorkOrders.filter((wo) => OPEN_WORK_ORDER_STATUSES.has(wo.status));
    const overdueWorkOrders = openWorkOrders.filter((wo) => Number.isFinite(wo.dueAtMs) && wo.dueAtMs < asOfMs);

    const createdAtMs = toMs(asset.created_at);
    const ageYears = Number.isFinite(createdAtMs) ? Math.max(0, (asOfMs - createdAtMs) / (365.25 * DAY_MS)) : 0;
    const lastFailureRecency = lastFailureAtMs === null ? 0 : Math.exp(-(asOfMs - lastFailureAtMs) / (90 * DAY_MS));
    const inspectionOverdue =
      lastInspectionAtMs === null ? 1 : asOfMs - lastInspectionAtMs > 180 * DAY_MS ? 1 : 0;
    const evidenceCount = assetEvents.length + openWorkOrders.length;

    const features = {
      failures90,
      services90,
      inspections90,
      failuresTotal: failures.length,
      openWorkOrders: openWorkOrders.length,
      overdueWorkOrders: overdueWorkOrders.length,
      ageYears: round4(Math.min(ageYears, caps.ageYears)),
      lastFailureRecency: round4(lastFailureRecency),
      inspectionOverdue,
      lastFailureAt: lastFailureAtMs === null ? null : new Date(lastFailureAtMs).toISOString(),
      lastInspectionAt: lastInspectionAtMs === null ? null : new Date(lastInspectionAtMs).toISOString(),
      evidenceCount
    };

    const base = {
      assetId,
      assetName: String(asset.name || ''),
      assetType: String(asset.asset_type || 'unknown'),
      assetStatus: String(asset.status || 'unknown'),
      features,
      advisoryOnly: true
    };

    if (String(asset.status) === 'retired') {
      forecasts.push({
        ...base,
        band: 'NOT_APPLICABLE',
        evidenceStatus: 'ASSET_RETIRED',
        probability: null,
        expectedFailuresInHorizon: null
      });
      continue;
    }

    if (evidenceCount === 0) {
      forecasts.push({
        ...base,
        band: 'UNKNOWN',
        evidenceStatus: 'NO_ASSET_EVIDENCE',
        probability: null,
        expectedFailuresInHorizon: null
      });
      continue;
    }

    const z =
      w.intercept +
      w.failures90 * Math.min(failures90, caps.failures90) +
      w.services90 * Math.min(services90, caps.services90) +
      w.inspections90 * Math.min(inspections90, caps.inspections90) +
      w.openWorkOrders * Math.min(openWorkOrders.length, caps.openWorkOrders) +
      w.overdueWorkOrders * Math.min(overdueWorkOrders.length, caps.overdueWorkOrders) +
      w.ageYears * Math.min(ageYears, caps.ageYears) +
      w.lastFailureRecency * lastFailureRecency +
      w.inspectionOverdue * inspectionOverdue;

    const perPeriod = 1 / (1 + Math.exp(-z));
    const probability = 1 - Math.pow(1 - perPeriod, horizonDays / 30);
    const band =
      probability >= MODEL.bands.high ? 'HIGH' : probability >= MODEL.bands.elevated ? 'ELEVATED' : 'LOW';

    forecasts.push({
      ...base,
      band,
      evidenceStatus: 'MODEL_OUTPUT',
      probability: round6(probability),
      expectedFailuresInHorizon: round4(probability)
    });
  }

  return { forecasts, assetsTruncated: dataset.assets.length > limit };
}

function forecastTraceHash(organizationId, asOfMs, horizonDays, forecasts) {
  return sha256Hex(
    canonicalStringify({
      modelVersion: MODEL_VERSION,
      organizationId,
      asOf: new Date(asOfMs).toISOString(),
      horizonDays,
      forecasts: forecasts
        .map((f) => ({
          assetId: f.assetId,
          band: f.band,
          probability: f.probability,
          features: f.features
        }))
        .sort((a, b) => (a.assetId < b.assetId ? -1 : a.assetId > b.assetId ? 1 : 0))
    })
  );
}

function buildCutoffs(dataset, asOfMs, horizonDays, stepDays, opts) {
  const out = [];
  if (Array.isArray(opts.cutoffs) && opts.cutoffs.length) {
    for (const raw of opts.cutoffs.slice(0, MAX_CUTOFFS)) {
      const ms = toMs(raw);
      if (Number.isFinite(ms) && ms < asOfMs) out.push(ms);
    }
    return [...new Set(out)].sort((a, b) => a - b);
  }
  if (!dataset.events.length) return [];
  const eventTimes = dataset.events.map((e) => e.atMs);
  const first = Number.isFinite(toMs(opts.cutoffStart)) ? toMs(opts.cutoffStart) : Math.min(...eventTimes);
  const last = asOfMs - horizonDays * DAY_MS;
  if (first > last) return [];
  for (let t = first; t <= last && out.length < MAX_CUTOFFS; t += stepDays * DAY_MS) out.push(t);
  return out;
}

function install(Store) {
  const p = Store.prototype;

  p.worldModelPredictivePolicy = function worldModelPredictivePolicy() {
    return {
      schemaVersion: SCHEMA_VERSION,
      modelVersion: MODEL_VERSION,
      policy: POLICY,
      weights: MODEL.weights,
      featureCaps: MODEL.featureCaps,
      horizonDaysDefault: MODEL.horizonDaysDefault,
      horizonDaysMax: MODEL.horizonDaysMax,
      bandThresholds: MODEL.bands,
      intervention: MODEL.intervention
    };
  };

  p.worldModelPredictiveForecast = function worldModelPredictiveForecast(ctx, opts = {}) {
    requireRole(ctx && ctx.role, 'read');
    const organizationId = requireTenant(ctx);
    const asOfMs = resolveAsOf(opts.asOf);
    const horizonDays = clampInt(opts.horizonDays, MODEL.horizonDaysDefault, 1, MODEL.horizonDaysMax);
    const limit = clampInt(opts.limit, 200, 1, 1000);

    const dataset = loadDataset(this.db, organizationId);
    const { forecasts, assetsTruncated } = buildForecast(dataset, organizationId, asOfMs, horizonDays, limit);

    const counts = {
      assets: dataset.assets.length,
      forecasted: 0,
      high: 0,
      elevated: 0,
      low: 0,
      unknown: 0,
      notApplicable: 0
    };
    for (const f of forecasts) {
      if (f.band === 'UNKNOWN') counts.unknown += 1;
      else if (f.band === 'NOT_APPLICABLE') counts.notApplicable += 1;
      else {
        counts.forecasted += 1;
        if (f.band === 'HIGH') counts.high += 1;
        else if (f.band === 'ELEVATED') counts.elevated += 1;
        else counts.low += 1;
      }
    }

    return {
      schemaVersion: SCHEMA_VERSION,
      modelVersion: MODEL_VERSION,
      policy: POLICY,
      organizationId,
      asOf: new Date(asOfMs).toISOString(),
      horizonDays,
      bandThresholds: MODEL.bands,
      forecasts,
      counts,
      truncation: { assets: assetsTruncated },
      noFutureLeakage: {
        cutoffApplied: true,
        cutoffRule: 'events (occurred_at <= asOf) and work orders (created_at <= asOf) only',
        eventsAfterAsOfExcluded: dataset.events.filter((e) => e.atMs > asOfMs).length,
        workOrdersAfterAsOfExcluded: dataset.workOrders.filter((wo) => wo.createdAtMs > asOfMs).length
      },
      sourceRowsLoaded: {
        assets: dataset.assets.length,
        events: dataset.events.length,
        workOrders: dataset.workOrders.length
      },
      traceHash: forecastTraceHash(organizationId, asOfMs, horizonDays, forecasts),
      advisoryOnly: true
    };
  };

  p.worldModelPredictiveRecommendations = function worldModelPredictiveRecommendations(ctx, opts = {}) {
    requireRole(ctx && ctx.role, 'read');
    const forecast = this.worldModelPredictiveForecast(ctx, opts);
    const items = forecast.forecasts
      .filter((f) => f.band === 'HIGH' || f.band === 'ELEVATED')
      .map((f) => ({
        assetId: f.assetId,
        assetName: f.assetName,
        assetType: f.assetType,
        riskBand: f.band,
        priority: f.band === 'HIGH' ? 'P1' : 'P2',
        action: f.band === 'HIGH' ? 'schedule_engineering_inspection' : 'schedule_preventive_inspection',
        rationale: [
          `failures_90d=${f.features.failures90}`,
          `services_90d=${f.features.services90}`,
          `inspections_90d=${f.features.inspections90}`,
          `open_work_orders=${f.features.openWorkOrders}`,
          `overdue_work_orders=${f.features.overdueWorkOrders}`,
          `inspection_overdue=${f.features.inspectionOverdue}`
        ],
        probability: f.probability,
        horizonDays: forecast.horizonDays,
        policy: 'ADVISORY_ONLY',
        autoExecute: false,
        executed: false,
        requiresHumanApproval: true,
        forecastTraceHash: forecast.traceHash
      }))
      .sort((a, b) => {
        if (b.probability !== a.probability) return b.probability - a.probability;
        return a.assetId < b.assetId ? -1 : a.assetId > b.assetId ? 1 : 0;
      });

    return {
      schemaVersion: RECOMMENDATION_SCHEMA_VERSION,
      modelVersion: MODEL_VERSION,
      policy: POLICY,
      organizationId: forecast.organizationId,
      asOf: forecast.asOf,
      horizonDays: forecast.horizonDays,
      recommendations: items,
      counts: { total: items.length, p1: items.filter((i) => i.priority === 'P1').length },
      forecastTraceHash: forecast.traceHash,
      traceHash: sha256Hex(
        canonicalStringify({
          forecastTraceHash: forecast.traceHash,
          items: items.map((i) => `${i.assetId}:${i.action}`)
        })
      ),
      advisoryOnly: true
    };
  };

  p.worldModelPredictiveSimulate = function worldModelPredictiveSimulate(ctx, opts = {}) {
    requireRole(ctx && ctx.role, 'read');
    const forecast = this.worldModelPredictiveForecast(ctx, opts);
    const complianceRate = clampRatio(opts.complianceRate, 1);

    let baselineExpectedFailures = 0;
    let projectedExpectedFailures = 0;
    let affectedAssets = 0;

    for (const f of forecast.forecasts) {
      if (f.probability === null) continue;
      baselineExpectedFailures += f.probability;
      const reduction =
        f.band === 'HIGH'
          ? MODEL.intervention.highRelativeRiskReduction
          : f.band === 'ELEVATED'
            ? MODEL.intervention.elevatedRelativeRiskReduction
            : 0;
      if (reduction > 0) affectedAssets += 1;
      projectedExpectedFailures += f.probability * (1 - reduction * complianceRate);
    }

    return {
      schemaVersion: SIMULATION_SCHEMA_VERSION,
      modelVersion: MODEL_VERSION,
      policy: POLICY,
      organizationId: forecast.organizationId,
      asOf: forecast.asOf,
      horizonDays: forecast.horizonDays,
      complianceRate,
      scenario: 'inspection_program_for_high_and_elevated_assets',
      affectedAssets,
      baselineExpectedFailures: round4(baselineExpectedFailures),
      projectedExpectedFailures: round4(projectedExpectedFailures),
      projectedAvoidedFailures: round4(baselineExpectedFailures - projectedExpectedFailures),
      assumptions: [
        'Heuristic hazard reduction, not a causal estimate: HIGH band assumes 45% relative risk reduction at full compliance, ELEVATED 25%.',
        'Probabilities are model outputs over observed operational history as of asOf; no events after asOf are used.',
        'Simulation is read-only and advisory; it schedules and executes nothing.'
      ],
      forecastTraceHash: forecast.traceHash,
      advisoryOnly: true
    };
  };

  p.worldModelPredictiveEvaluate = function worldModelPredictiveEvaluate(ctx, opts = {}) {
    requireRole(ctx && ctx.role, 'read');
    const organizationId = requireTenant(ctx);
    const asOfMs = resolveAsOf(opts.asOf);
    const horizonDays = clampInt(opts.horizonDays, MODEL.horizonDaysDefault, 1, MODEL.horizonDaysMax);
    const stepDays = clampInt(opts.stepDays, MODEL.horizonDaysDefault, 1, 90);
    const threshold = clampRatio(opts.threshold, 0.5);
    const limit = clampInt(opts.limit, 200, 1, 1000);
    const horizonMs = horizonDays * DAY_MS;

    const dataset = loadDataset(this.db, organizationId);
    const cutoffMsList = buildCutoffs(dataset, asOfMs, horizonDays, stepDays, opts);

    const counts = { TP: 0, FP: 0, FN: 0, TN: 0 };
    const allObservations = [];

    for (const cutoffMs of cutoffMsList) {
      const { forecasts } = buildForecast(dataset, organizationId, cutoffMs, horizonDays, limit);
      for (const f of forecasts) {
        if (f.probability === null) continue;
        const actual = dataset.events.some(
          (e) =>
            e.assetId === f.assetId &&
            e.eventType === 'failure' &&
            e.atMs > cutoffMs &&
            e.atMs <= cutoffMs + horizonMs
        );
        const predicted = f.probability >= threshold;
        if (predicted && actual) counts.TP += 1;
        else if (predicted && !actual) counts.FP += 1;
        else if (!predicted && actual) counts.FN += 1;
        else counts.TN += 1;
        allObservations.push({
          cutoff: new Date(cutoffMs).toISOString(),
          assetId: f.assetId,
          band: f.band,
          probability: f.probability,
          predicted,
          actualFailureInHorizon: actual
        });
      }
    }

    const precisionDenom = counts.TP + counts.FP;
    const recallDenom = counts.TP + counts.FN;
    const precisionRaw = precisionDenom > 0 ? counts.TP / precisionDenom : null;
    const recallRaw = recallDenom > 0 ? counts.TP / recallDenom : null;
    const f1Raw =
      precisionRaw !== null && recallRaw !== null && precisionRaw + recallRaw > 0
        ? (2 * precisionRaw * recallRaw) / (precisionRaw + recallRaw)
        : null;
    const observationCount = allObservations.length;
    const status = observationCount === 0 ? 'INSUFFICIENT_OBSERVATIONS' : 'MEASURED';

    return {
      schemaVersion: EVALUATION_SCHEMA_VERSION,
      modelVersion: MODEL_VERSION,
      policy: POLICY,
      organizationId,
      asOf: new Date(asOfMs).toISOString(),
      horizonDays,
      threshold,
      cutoffs: cutoffMsList.map((ms) => new Date(ms).toISOString()),
      counts,
      observationCount,
      precision: precisionRaw === null ? null : round4(precisionRaw),
      recall: recallRaw === null ? null : round4(recallRaw),
      f1: f1Raw === null ? null : round4(f1Raw),
      precisionDefined: precisionRaw !== null,
      recallDefined: recallRaw !== null,
      status,
      observations: allObservations.slice(0, MAX_OBSERVATIONS_RETURNED),
      observationsTruncated: observationCount > MAX_OBSERVATIONS_RETURNED,
      leakageGuard:
        'For every cutoff: features use rows with occurred_at/created_at <= cutoff; outcome uses failure events in (cutoff, cutoff + horizonDays].',
      traceHash: sha256Hex(
        canonicalStringify({
          modelVersion: MODEL_VERSION,
          organizationId,
          asOf: new Date(asOfMs).toISOString(),
          horizonDays,
          threshold,
          cutoffs: cutoffMsList.map((ms) => new Date(ms).toISOString()),
          counts,
          observationCount
        })
      ),
      advisoryOnly: true
    };
  };

  return p;
}

module.exports = {
  install,
  SCHEMA_VERSION,
  EVALUATION_SCHEMA_VERSION,
  SIMULATION_SCHEMA_VERSION,
  RECOMMENDATION_SCHEMA_VERSION,
  MODEL_VERSION,
  POLICY,
  MODEL
};
