'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');

const agentic = require('../src/enterprise-agentic-runtime');
const dispatch = require('../src/autonomous-field-dispatch');
const predictive = require('../src/predictive-maintenance');
const zt = require('../src/zero-trust-continuous');
const delivery = require('../src/channel-delivery-reconciliation');
const qr = require('../src/qr-user-login');
const mcp = require('../src/mcp-server');

function store() {
  return {
    __agents: new Map(),
    __agentProposals: new Map(),
    __agentProposalById: new Map(),
    __agentAudit: [],
    __deliveries: new Map(),
    __qrLogins: new Map(),
    getWorkOrder(ctx, id) {
      return {
        id,
        status: 'open',
        assigned_to: null,
        priority: 'high',
        required_skills: ['hvac'],
        location: { lat: 30.0, lng: 31.0 },
        due_at: new Date(Date.now() + 86400000).toISOString()
      };
    },
    dispatchCandidates() {
      return [
        { user_id: 't1', skills: [{ skill: 'hvac' }], distanceKm: 5, activeAppointments: 1, available: true },
        { user_id: 't2', skills: [{ skill: 'electrical' }], distanceKm: 2, activeAppointments: 0, available: true },
        { user_id: 't3', skills: [{ skill: 'hvac' }, { skill: 'electrical' }], distanceKm: 12, activeAppointments: 3, available: true }
      ];
    },
    listWorkOrderParts() { return [{ status: 'reserved' }]; },
    getAssetIntelligence(ctx, assetId) {
      const now = Date.now();
      return {
        asset: { id: assetId, asset_type: 'pump' },
        events: [
          { event_type: 'failure', occurred_at: new Date(now - 10 * 86400000).toISOString() },
          { event_type: 'failure', occurred_at: new Date(now - 20 * 86400000).toISOString() },
          { event_type: 'repair', occurred_at: new Date(now - 15 * 86400000).toISOString() },
          { event_type: 'inspection', occurred_at: new Date(now - 100 * 86400000).toISOString() }
        ]
      };
    }
  };
}

test('agentic: register, propose, dual-path approval, kill switch, anti-dupe', () => {
  const s = store();
  const ctx = { organizationId: 'org-a', userId: 'u1', role: 'admin' };
  const agent = agentic.registerAgent(s, ctx, { name: 'Field Agent', domain: 'field' });
  assert.equal(agent.status, 'active');
  const p1 = agentic.proposeAction(s, ctx, agent.id, {
    actionType: 'propose_reassign',
    target: { workOrderId: 'wo-1' },
    reasons: ['technician delayed']
  });
  assert.equal(p1.status, 'pending_approval');
  assert.equal(p1.humanApprovalRequired, true);
  assert.throws(() => agentic.proposeAction(s, ctx, agent.id, {
    actionType: 'propose_reassign',
    target: { workOrderId: 'wo-1' },
    reasons: ['technician delayed']
  }), /ACTION_DUPLICATE_BLOCKED/);
  const approved = agentic.decideProposal(s, ctx, p1.id, 'approve');
  assert.equal(approved.status, 'approved');
  const executed = agentic.executeProposal(s, ctx, p1.id, (rec) => ({ assigned: rec.target.workOrderId }));
  assert.equal(executed.status, 'executed');
  agentic.setKillSwitch(s, ctx, agent.id, true);
  assert.throws(() => agentic.proposeAction(s, ctx, agent.id, {
    actionType: 'propose_dispatch',
    target: { workOrderId: 'wo-2' },
    reasons: ['new job']
  }), /AGENT_FROZEN/);
  const report = agentic.agentAccuracyReport(s, ctx, agent.id);
  assert.ok(report.metrics.executed >= 1);
  assert.ok(s.__agentAudit.length >= 3);
});

test('agentic: low-impact auto path and forbidden action', () => {
  const s = store();
  const ctx = { organizationId: 'org-a', userId: 'u1' };
  const agent = agentic.registerAgent(s, ctx, { name: 'Sec', domain: 'security' });
  const p = agentic.proposeAction(s, ctx, agent.id, {
    actionType: 'keep_safe_mode',
    target: { scope: 'runtime' },
    reasons: ['anomaly']
  });
  assert.equal(p.status, 'auto_approved');
  assert.throws(() => agentic.proposeAction(s, ctx, agent.id, {
    actionType: 'delete_production',
    target: {},
    reasons: ['no']
  }), /ACTION_NOT_ALLOWLISTED/);
});

test('dispatch: skill/distance ranking prefers matched skilled tech', () => {
  const s = store();
  const ctx = { organizationId: 'org-a', userId: 'u1' };
  const plan = dispatch.buildFieldDispatchPlan(s, ctx, 'wo-9');
  assert.equal(plan.schemaVersion, 'opscore.field-dispatch-plan.v2');
  assert.equal(plan.humanApprovalRequired, true);
  assert.equal(plan.automaticExecution, false);
  assert.ok(plan.candidates.length >= 3);
  // t1 and t3 have hvac; t1 closer with lower load should rank high
  assert.equal(plan.recommendedCandidate.technicianId, 't1');
  const re = dispatch.reassignmentPlan(s, ctx, 'wo-9', 'delay');
  assert.equal(re.status, 'REASSIGNMENT_CANDIDATES');
});

test('predictive: probability score + holdout accuracy measurable', () => {
  const s = store();
  const ctx = { organizationId: 'org-a', userId: 'u1' };
  const intel = s.getAssetIntelligence(ctx, 'asset-1');
  const a = predictive.assessPredictiveMaintenance(intel);
  assert.ok(['HIGH', 'ELEVATED', 'LOW', 'UNKNOWN'].includes(a.status));
  assert.equal(a.governance.predictiveModelClaimed, false);
  assert.ok(a.failureProbability == null || (a.failureProbability >= 0 && a.failureProbability <= 1));
  const holdout = predictive.evaluateHoldoutAccuracy([
    { assetIntelligence: intel, label: a.status },
    { assetIntelligence: { asset: { id: 'x', asset_type: 'fan' }, events: [] }, label: 'UNKNOWN' }
  ]);
  assert.equal(holdout.sampleCount, 2);
  assert.ok(holdout.accuracy >= 0.5);
  assert.equal(holdout.governance.predictiveModelClaimed, false);
});

test('zero-trust: continuous verification fail-closed', () => {
  const ctx = {
    organizationId: 'org-a',
    userId: 'u1',
    role: 'admin',
    sessionIssuedAt: new Date().toISOString(),
    deviceFingerprint: 'dev-1',
    scopes: ['work_orders:read']
  };
  const ok = zt.verifyContinuous(ctx, { deviceFingerprint: 'dev-1' }, { requireDeviceBinding: true, requiredScopes: ['work_orders:read'] });
  assert.equal(ok.ok, true);
  const bad = zt.verifyContinuous(ctx, { deviceFingerprint: 'other' }, { requireDeviceBinding: true });
  assert.equal(bad.ok, false);
  assert.ok(bad.reasons.includes('DEVICE_BINDING_MISMATCH'));
  assert.throws(() => zt.assertContinuous({}, {}, {}), /ZERO_TRUST_REJECTED/);
});

test('channel delivery: lifecycle + tenant isolation', () => {
  const s = store();
  const a = { organizationId: 'org-a', userId: 'u1' };
  const b = { organizationId: 'org-b', userId: 'u2' };
  const d = delivery.createDelivery(s, a, { channel: 'whatsapp', conversationId: 'c1' });
  assert.equal(d.status, 'queued');
  delivery.markSent(s, a, d.id, 'prov-1');
  const done = delivery.markDelivered(s, a, d.id);
  assert.equal(done.status, 'delivered');
  const iso = delivery.tenantIsolationCheck(s, 'org-a', 'org-b', d.id);
  assert.equal(iso.visibleToA, true);
  assert.equal(iso.visibleToB, false);
  assert.throws(() => delivery.createDelivery(s, a, { channel: 'sms' }), /CHANNEL_UNSUPPORTED/);
});

test('qr user login: challenge approve consume, reject cross-tenant', () => {
  const s = store();
  const challenge = qr.createLoginChallenge(s, null, { organizationId: 'org-a', deviceFingerprint: 'phone-1' });
  assert.ok(challenge.qrPayload.startsWith('opscore://login/'));
  const secret = challenge.qrPayload.split('c=')[1];
  assert.throws(() => qr.approveLoginChallenge(s, { organizationId: 'org-b', userId: 'u9' }, challenge.challengeId, secret), /QR_TENANT_MISMATCH/);
  qr.approveLoginChallenge(s, { organizationId: 'org-a', userId: 'u1' }, challenge.challengeId, secret);
  const session = qr.consumeLoginChallenge(s, challenge.challengeId, secret, 'phone-1');
  assert.equal(session.userId, 'u1');
  assert.equal(session.organizationId, 'org-a');
  assert.throws(() => qr.consumeLoginChallenge(s, challenge.challengeId, secret, 'phone-1'), /QR_NOT_APPROVED/);
});

test('mcp: rate limit trips after threshold', () => {
  assert.equal(typeof mcp.enforceMcpRateLimit, 'function');
  const key = 'tenant-rate-' + Date.now();
  for (let i = 0; i < 60; i++) mcp.enforceMcpRateLimit(key, 60, 60_000);
  assert.throws(() => mcp.enforceMcpRateLimit(key, 60, 60_000), /MCP_RATE_LIMIT_EXCEEDED/);
});
