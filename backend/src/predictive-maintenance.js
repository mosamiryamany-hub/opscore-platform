'use strict';

const WINDOW_MS = 180 * 24 * 60 * 60 * 1000;

function assessPredictiveMaintenance(assetIntelligence, options = {}) {
  if (!assetIntelligence || !assetIntelligence.asset) throw new Error('ASSET_INTELLIGENCE_REQUIRED');
  const now = Number.isFinite(options.now) ? options.now : Date.now();
  const events = Array.isArray(assetIntelligence.events) ? assetIntelligence.events : [];
  const recent = events.filter(event => {
    const at = Date.parse(event.occurred_at || event.occurredAt || '');
    return Number.isFinite(at) && at <= now && now - at <= WINDOW_MS;
  });
  const failures = recent.filter(event => event.event_type === 'failure').length;
  const services = recent.filter(event => ['service', 'repair'].includes(event.event_type)).length;
  const inspections = recent.filter(event => event.event_type === 'inspection');
  const latestInspectionAt = inspections.map(x => Date.parse(x.occurred_at || x.occurredAt || '')).filter(Number.isFinite).sort((a,b) => b-a)[0] || null;
  const inspectionOverdue = latestInspectionAt === null || now - latestInspectionAt > WINDOW_MS;
  const evidenceCount = recent.length;
  const risk = evidenceCount === 0 ? 'UNKNOWN'
    : failures >= 2 || (failures >= 1 && services >= 3) ? 'HIGH'
    : failures === 1 || services >= 3 || inspectionOverdue ? 'ELEVATED' : 'LOW';
  const recommendation = risk === 'HIGH' ? 'PRIORITIZE_ENGINEERING_INSPECTION'
    : risk === 'ELEVATED' ? 'SCHEDULE_PREVENTIVE_INSPECTION'
    : risk === 'LOW' ? 'CONTINUE_SCHEDULED_MAINTENANCE' : 'COLLECT_ASSET_TELEMETRY_AND_SERVICE_HISTORY';
  const retrieved = Array.isArray(options.knowledgeItems) ? options.knowledgeItems.slice(0, 8).map(item => ({
    sourceType: String(item.source_type || item.sourceType || 'unknown').slice(0, 40),
    sourceId: String(item.source_id || item.sourceId || '').slice(0, 128),
    similarity: Number.isFinite(Number(item.similarity)) ? Number(item.similarity) : null,
    contentSha256: String(item.content_sha256 || item.contentSha256 || '').slice(0, 64),
    excerpt: String(item.content || '').slice(0, 600)
  })) : [];
  // Additive score for monitoring only — does not change risk labels.
  const failureProbability = evidenceCount === 0 ? null
    : Math.max(0.02, Math.min(0.95, 1 - Math.exp(-(0.2 * failures + 0.05 * services + (inspectionOverdue ? 0.2 : 0)))));
  return {
    schemaVersion: 'opscore.predictive-maintenance.assessment.v1',
    assetId: String(assetIntelligence.asset.id),
    assetType: String(assetIntelligence.asset.asset_type || 'unknown'),
    status: risk,
    horizonDays: 180,
    failureProbability,
    confidence: evidenceCount >= 8 ? 0.75 : evidenceCount >= 3 ? 0.55 : evidenceCount === 0 ? 0.1 : 0.35,
    evidence: { recentEventCount: evidenceCount, failures, serviceOrRepairEvents: services, latestInspectionAt: latestInspectionAt ? new Date(latestInspectionAt).toISOString() : null, inspectionOverdue },
    recommendation,
    retrieval: {
      mode: retrieved.length ? 'tenant_scoped_pgvector_retrieval' : 'no_retrieved_knowledge',
      items: retrieved,
      note: 'Retrieved snippets are evidence, not validated manufacturer procedures. The current knowledge index does not establish complete OEM manual coverage.'
    },
    governance: {
      predictiveModelClaimed: false,
      ticketCreated: false,
      machineControlIssued: false,
      humanReviewRequired: true,
      basis: 'Explainable 180-day event-history heuristic; not a calibrated failure-probability model.',
      modelFamily: 'explainable_event_history_heuristic_v1'
    }
  };
}

function evaluateHoldoutAccuracy(samples) {
  if (!Array.isArray(samples) || !samples.length) {
    return { sampleCount: 0, accuracy: null, byLabel: {}, note: 'No holdout samples provided' };
  }
  let correct = 0;
  const byLabel = {};
  for (const sample of samples) {
    const pred = assessPredictiveMaintenance(sample.assetIntelligence, { now: sample.now });
    const label = String(sample.label || 'UNKNOWN').toUpperCase();
    const p = pred.status;
    byLabel[label] = byLabel[label] || { n: 0, hit: 0 };
    byLabel[label].n += 1;
    if (p === label) {
      correct += 1;
      byLabel[label].hit += 1;
    }
  }
  return {
    sampleCount: samples.length,
    accuracy: correct / samples.length,
    byLabel,
    governance: {
      predictiveModelClaimed: false,
      note: 'Holdout accuracy for the heuristic only; not a certified production model score.'
    }
  };
}

async function buildPredictiveMaintenanceAssessment(store, ctx, assetId, options = {}) {
  if (!ctx || !ctx.organizationId) throw new Error('AUTHENTICATED_TENANT_REQUIRED');
  const intelligence = store.getAssetIntelligence(ctx, assetId);
  let knowledgeItems = [];
  if (typeof options.searchKnowledge === 'function') {
    const query = ['maintenance guidance', intelligence.asset.asset_type, ...intelligence.events.slice(0, 5).map(x => x.event_type)].join(' ');
    const result = await options.searchKnowledge(query);
    knowledgeItems = result?.items || [];
  }
  return assessPredictiveMaintenance(intelligence, { now: options.now, knowledgeItems });
}

module.exports = { WINDOW_MS, assessPredictiveMaintenance, buildPredictiveMaintenanceAssessment, evaluateHoldoutAccuracy };
