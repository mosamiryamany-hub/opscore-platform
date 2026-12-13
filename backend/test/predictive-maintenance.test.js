'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { assessPredictiveMaintenance, buildPredictiveMaintenanceAssessment } = require('../src/predictive-maintenance');

const now = Date.parse('2026-12-13T00:00:00.000Z');
function asset(events) {
  return { asset: { id: 'asset-a', asset_type: 'pump' }, events };
}

test('maintenance assessment is explainable and reports unknown when history is absent', () => {
  const out = assessPredictiveMaintenance(asset([]), { now });
  assert.equal(out.status, 'UNKNOWN');
  assert.equal(out.governance.predictiveModelClaimed, false);
  assert.equal(out.governance.ticketCreated, false);
  assert.equal(out.recommendation, 'COLLECT_ASSET_TELEMETRY_AND_SERVICE_HISTORY');
});

test('recent repeated failures raise a high-priority recommendation', () => {
  const out = assessPredictiveMaintenance(asset([
    { event_type: 'failure', occurred_at: '2026-10-01T00:00:00Z' },
    { event_type: 'repair', occurred_at: '2026-10-02T00:00:00Z' },
    { event_type: 'failure', occurred_at: '2026-11-01T00:00:00Z' }
  ]), { now });
  assert.equal(out.status, 'HIGH');
  assert.equal(out.evidence.failures, 2);
  assert.equal(out.recommendation, 'PRIORITIZE_ENGINEERING_INSPECTION');
});

test('old and future events are excluded from the 180-day evidence window', () => {
  const out = assessPredictiveMaintenance(asset([
    { event_type: 'failure', occurred_at: '2025-01-01T00:00:00Z' },
    { event_type: 'failure', occurred_at: '2027-01-01T00:00:00Z' },
    { event_type: 'inspection', occurred_at: '2026-11-01T00:00:00Z' }
  ]), { now });
  assert.equal(out.evidence.recentEventCount, 1);
  assert.equal(out.status, 'LOW');
});

test('retrieved knowledge is tenant-context output and never represented as OEM-certified procedure', async () => {
  let querySeen = '';
  const store = { getAssetIntelligence(ctx, id) { assert.equal(ctx.organizationId, 'tenant-a'); assert.equal(id, 'asset-a'); return asset([{ event_type: 'failure', occurred_at: '2026-11-01T00:00:00Z' }]); } };
  const out = await buildPredictiveMaintenanceAssessment(store, { organizationId: 'tenant-a' }, 'asset-a', {
    now,
    async searchKnowledge(query) { querySeen = query; return { items: [{ source_type: 'asset_event', source_id: 'evt-1', content: 'pump vibration alert', similarity: 0.91, content_sha256: 'a'.repeat(64) }] }; }
  });
  assert.match(querySeen, /pump/);
  assert.equal(out.retrieval.mode, 'tenant_scoped_pgvector_retrieval');
  assert.match(out.retrieval.note, /does not establish complete OEM manual coverage/);
  assert.equal(out.governance.humanReviewRequired, true);
});

test('invalid asset intelligence fails closed', () => {
  assert.throws(() => assessPredictiveMaintenance(null, { now }), /ASSET_INTELLIGENCE_REQUIRED/);
});
