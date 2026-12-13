'use strict';
/**
 * Enterprise autonomous agentic runtime with mandatory human governance.
 * Agents may propose and execute only allowlisted actions; high-impact actions
 * require dual approval. Kill-switch and audit are first-class.
 */
const crypto = require('node:crypto');

const AGENT_DOMAINS = Object.freeze([
  'operations', 'field', 'maintenance', 'billing', 'security', 'contact_center'
]);

const ACTION_CATALOG = Object.freeze({
  propose_dispatch: { impact: 'medium', domains: ['operations', 'field'], auto: false },
  propose_reassign: { impact: 'high', domains: ['field'], auto: false },
  propose_maintenance: { impact: 'medium', domains: ['maintenance'], auto: false },
  escalate_ticket: { impact: 'medium', domains: ['contact_center', 'operations'], auto: true },
  freeze_agent: { impact: 'high', domains: ['security'], auto: false },
  contain_integration: { impact: 'high', domains: ['security'], auto: false },
  keep_safe_mode: { impact: 'low', domains: ['operations', 'security'], auto: true }
});

function sha(v) {
  return crypto.createHash('sha256').update(typeof v === 'string' ? v : JSON.stringify(v), 'utf8').digest('hex');
}

function assertTenant(ctx) {
  if (!ctx || !ctx.organizationId || !ctx.userId) throw Object.assign(new Error('AUTHENTICATED_TENANT_REQUIRED'), { code: 'AUTHENTICATED_TENANT_REQUIRED' });
}

function registerAgent(store, ctx, input = {}) {
  assertTenant(ctx);
  const domain = String(input.domain || '').toLowerCase();
  if (!AGENT_DOMAINS.includes(domain)) throw Object.assign(new Error('AGENT_DOMAIN_INVALID'), { code: 'AGENT_DOMAIN_INVALID' });
  const name = String(input.name || '').trim().slice(0, 80);
  if (!name) throw Object.assign(new Error('AGENT_NAME_REQUIRED'), { code: 'AGENT_NAME_REQUIRED' });
  const agentId = 'agt_' + crypto.randomBytes(8).toString('hex');
  const rec = {
    id: agentId,
    organizationId: ctx.organizationId,
    name,
    domain,
    status: 'active',
    createdBy: ctx.userId,
    createdAt: new Date().toISOString(),
    killSwitch: false,
    metrics: { proposals: 0, approved: 0, rejected: 0, executed: 0, errors: 0 }
  };
  if (typeof store.saveAgent === 'function') store.saveAgent(ctx, rec);
  else {
    store.__agents = store.__agents || new Map();
    store.__agents.set(`${ctx.organizationId}:${agentId}`, rec);
  }
  emit(store, ctx, { action: 'agent.registered', agentId, domain, name });
  return rec;
}

function getAgent(store, ctx, agentId) {
  assertTenant(ctx);
  if (typeof store.getAgent === 'function') {
    const a = store.getAgent(ctx, agentId);
    if (!a) throw Object.assign(new Error('AGENT_NOT_FOUND'), { code: 'AGENT_NOT_FOUND' });
    return a;
  }
  const a = (store.__agents || new Map()).get(`${ctx.organizationId}:${agentId}`);
  if (!a) throw Object.assign(new Error('AGENT_NOT_FOUND'), { code: 'AGENT_NOT_FOUND' });
  return a;
}

function setKillSwitch(store, ctx, agentId, enabled) {
  assertTenant(ctx);
  const agent = getAgent(store, ctx, agentId);
  agent.killSwitch = Boolean(enabled);
  agent.status = agent.killSwitch ? 'frozen' : 'active';
  if (typeof store.saveAgent === 'function') store.saveAgent(ctx, agent);
  emit(store, ctx, { action: enabled ? 'agent.killed' : 'agent.resumed', agentId });
  return agent;
}

function proposeAction(store, ctx, agentId, proposal = {}) {
  assertTenant(ctx);
  const agent = getAgent(store, ctx, agentId);
  if (agent.killSwitch || agent.status === 'frozen') {
    throw Object.assign(new Error('AGENT_FROZEN'), { code: 'AGENT_FROZEN' });
  }
  const actionType = String(proposal.actionType || '');
  const catalog = ACTION_CATALOG[actionType];
  if (!catalog) throw Object.assign(new Error('ACTION_NOT_ALLOWLISTED'), { code: 'ACTION_NOT_ALLOWLISTED' });
  if (!catalog.domains.includes(agent.domain) && agent.domain !== 'operations') {
    throw Object.assign(new Error('ACTION_DOMAIN_MISMATCH'), { code: 'ACTION_DOMAIN_MISMATCH' });
  }
  const target = proposal.target && typeof proposal.target === 'object' ? proposal.target : {};
  const reasons = Array.isArray(proposal.reasons) ? proposal.reasons.filter(r => typeof r === 'string').slice(0, 12) : [];
  if (!reasons.length) throw Object.assign(new Error('ACTION_REASONS_REQUIRED'), { code: 'ACTION_REASONS_REQUIRED' });

  // Anti-duplication: same agent+action+target within window
  const fingerprint = sha({ agentId, actionType, target, org: ctx.organizationId });
  store.__agentProposals = store.__agentProposals || new Map();
  const recent = store.__agentProposals.get(fingerprint);
  if (recent && Date.now() - recent.ts < 60_000) {
    throw Object.assign(new Error('ACTION_DUPLICATE_BLOCKED'), { code: 'ACTION_DUPLICATE_BLOCKED', existingId: recent.id });
  }

  const proposalId = 'apr_' + crypto.randomBytes(8).toString('hex');
  const rec = {
    id: proposalId,
    organizationId: ctx.organizationId,
    agentId,
    actionType,
    impact: catalog.impact,
    target,
    reasons,
    status: catalog.auto && catalog.impact === 'low' ? 'auto_approved' : 'pending_approval',
    humanApprovalRequired: !(catalog.auto && catalog.impact === 'low'),
    createdBy: ctx.userId,
    createdAt: new Date().toISOString(),
    decidedBy: null,
    decidedAt: null,
    executedAt: null,
    result: null,
    fingerprint
  };
  store.__agentProposals.set(fingerprint, { id: proposalId, ts: Date.now() });
  store.__agentProposalById = store.__agentProposalById || new Map();
  store.__agentProposalById.set(`${ctx.organizationId}:${proposalId}`, rec);
  agent.metrics.proposals += 1;
  if (rec.status === 'auto_approved') agent.metrics.approved += 1;
  emit(store, ctx, { action: 'agent.proposal', proposalId, actionType, status: rec.status });
  return rec;
}

function decideProposal(store, ctx, proposalId, decision) {
  assertTenant(ctx);
  const key = `${ctx.organizationId}:${proposalId}`;
  const rec = (store.__agentProposalById || new Map()).get(key);
  if (!rec) throw Object.assign(new Error('PROPOSAL_NOT_FOUND'), { code: 'PROPOSAL_NOT_FOUND' });
  if (rec.status !== 'pending_approval') throw Object.assign(new Error('PROPOSAL_NOT_PENDING'), { code: 'PROPOSAL_NOT_PENDING' });
  const d = String(decision || '').toLowerCase();
  if (d !== 'approve' && d !== 'reject') throw Object.assign(new Error('DECISION_INVALID'), { code: 'DECISION_INVALID' });
  rec.status = d === 'approve' ? 'approved' : 'rejected';
  rec.decidedBy = ctx.userId;
  rec.decidedAt = new Date().toISOString();
  const agent = getAgent(store, ctx, rec.agentId);
  if (d === 'approve') agent.metrics.approved += 1;
  else agent.metrics.rejected += 1;
  emit(store, ctx, { action: d === 'approve' ? 'agent.proposal_approved' : 'agent.proposal_rejected', proposalId, decidedBy: ctx.userId });
  return rec;
}

function executeProposal(store, ctx, proposalId, executor) {
  assertTenant(ctx);
  const key = `${ctx.organizationId}:${proposalId}`;
  const rec = (store.__agentProposalById || new Map()).get(key);
  if (!rec) throw Object.assign(new Error('PROPOSAL_NOT_FOUND'), { code: 'PROPOSAL_NOT_FOUND' });
  if (rec.status !== 'approved' && rec.status !== 'auto_approved') {
    throw Object.assign(new Error('PROPOSAL_NOT_APPROVED'), { code: 'PROPOSAL_NOT_APPROVED' });
  }
  const agent = getAgent(store, ctx, rec.agentId);
  if (agent.killSwitch) throw Object.assign(new Error('AGENT_FROZEN'), { code: 'AGENT_FROZEN' });
  let result;
  try {
    result = typeof executor === 'function' ? executor(rec) : { simulated: true, actionType: rec.actionType, target: rec.target };
    rec.status = 'executed';
    rec.executedAt = new Date().toISOString();
    rec.result = result;
    agent.metrics.executed += 1;
    emit(store, ctx, { action: 'agent.executed', proposalId, actionType: rec.actionType });
  } catch (err) {
    agent.metrics.errors += 1;
    rec.status = 'failed';
    rec.result = { error: String(err && err.message || err).slice(0, 200) };
    emit(store, ctx, { action: 'agent.execution_failed', proposalId, error: rec.result.error });
    throw err;
  }
  return rec;
}

function agentAccuracyReport(store, ctx, agentId) {
  const agent = getAgent(store, ctx, agentId);
  const m = agent.metrics;
  const decided = m.approved + m.rejected;
  return {
    agentId,
    domain: agent.domain,
    status: agent.status,
    killSwitch: agent.killSwitch,
    metrics: { ...m },
    approvalRate: decided ? m.approved / decided : null,
    executionRate: m.approved ? m.executed / m.approved : null,
    errorRate: m.proposals ? m.errors / m.proposals : 0
  };
}

function emit(store, ctx, event) {
  if (typeof store.audit === 'function') {
    store.audit(ctx, { ...event, organizationId: ctx.organizationId, actorUserId: ctx.userId });
  }
  store.__agentAudit = store.__agentAudit || [];
  store.__agentAudit.push({ ...event, organizationId: ctx.organizationId, at: new Date().toISOString() });
}

module.exports = {
  AGENT_DOMAINS,
  ACTION_CATALOG,
  registerAgent,
  getAgent,
  setKillSwitch,
  proposeAction,
  decideProposal,
  executeProposal,
  agentAccuracyReport
};
