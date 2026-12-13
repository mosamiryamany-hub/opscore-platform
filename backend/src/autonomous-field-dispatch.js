'use strict';

/**
 * Autonomous field dispatch planner with skill/distance/priority ranking,
 * reassignment, escalation, and mandatory human approval for execution.
 * Does not mutate assignments unless an explicit approve+execute path is used.
 */

function haversineKm(a, b) {
  if (!a || !b || a.lat == null || a.lng == null || b.lat == null || b.lng == null) return null;
  const toRad = (d) => (Number(d) * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

function skillMatchScore(required, candidateSkills) {
  const need = new Set((required || []).map((s) => String(s).toLowerCase()));
  if (!need.size) return 0.5;
  const have = new Set((candidateSkills || []).map((s) => String(s).toLowerCase()));
  let hit = 0;
  for (const s of need) if (have.has(s)) hit += 1;
  return hit / need.size;
}

function rankCandidates(workOrder, candidates, options = {}) {
  const requiredSkills = options.requiredSkills
    || (Array.isArray(workOrder.required_skills) ? workOrder.required_skills : [])
    || [];
  const woLoc = workOrder.location || workOrder.geo || null;
  const priorityWeight = { critical: 1.4, high: 1.2, normal: 1.0, low: 0.85 }[String(workOrder.priority || 'normal').toLowerCase()] || 1;

  return candidates.map((c) => {
    const skills = Array.isArray(c.skills)
      ? c.skills.map((x) => (typeof x === 'string' ? x : x.skill)).filter(Boolean)
      : [];
    const skillScore = skillMatchScore(requiredSkills, skills);
    const distanceKm = Number.isFinite(c.distanceKm)
      ? Number(c.distanceKm)
      : haversineKm(woLoc, c.location || c.geo);
    const distanceScore = distanceKm == null ? 0.4 : Math.max(0, 1 - Math.min(distanceKm, 80) / 80);
    const load = Number(c.activeAppointments);
    const loadScore = Number.isFinite(load) ? Math.max(0, 1 - Math.min(load, 8) / 8) : 0.5;
    const availability = c.available === false ? 0 : 1;
    const composite = (0.4 * skillScore + 0.3 * distanceScore + 0.2 * loadScore + 0.1 * availability) * priorityWeight;
    return {
      technicianId: c.user_id || c.technicianId || null,
      skills,
      distanceKm: distanceKm == null ? null : Math.round(distanceKm * 100) / 100,
      activeAppointments: Number.isFinite(load) ? load : null,
      skillScore: Math.round(skillScore * 1000) / 1000,
      distanceScore: Math.round(distanceScore * 1000) / 1000,
      loadScore: Math.round(loadScore * 1000) / 1000,
      compositeScore: Math.round(composite * 1000) / 1000,
      available: c.available !== false,
      rankingBasis: ['skill match', 'distance', 'active load', 'availability', 'work-order priority']
    };
  }).sort((a, b) => b.compositeScore - a.compositeScore)
    .map((row, index) => ({ rank: index + 1, ...row }));
}

function buildFieldDispatchPlan(store, ctx, workOrderId, options = {}) {
  if (!ctx || !ctx.organizationId || !ctx.userId) throw new Error('AUTHENTICATED_TENANT_REQUIRED');
  const id = String(workOrderId || '').trim();
  if (!id || id.length > 128) throw new Error('WORK_ORDER_ID_INVALID');
  const workOrder = store.getWorkOrder(ctx, id);
  const terminal = ['completed', 'cancelled'].includes(String(workOrder.status || '').toLowerCase());
  if (terminal) {
    return {
      schemaVersion: 'opscore.field-dispatch-plan.v2',
      status: 'NOT_DISPATCHABLE',
      workOrderId: id,
      reason: 'WORK_ORDER_TERMINAL',
      automaticExecution: false,
      humanApprovalRequired: true,
      candidates: []
    };
  }
  const candidates = store.dispatchCandidates(ctx, id);
  if (!Array.isArray(candidates)) throw new Error('DISPATCH_CANDIDATE_RESULT_INVALID');
  const parts = typeof store.listWorkOrderParts === 'function' ? store.listWorkOrderParts(ctx, id) : [];
  const ranked = rankCandidates(workOrder, candidates.slice(0, 50), options);
  const assigned = Boolean(workOrder.assigned_to);
  const overdue = workOrder.due_at && new Date(workOrder.due_at).getTime() < Date.now();
  return {
    schemaVersion: 'opscore.field-dispatch-plan.v2',
    status: ranked.length ? (assigned ? 'REASSIGNMENT_REVIEW' : 'CANDIDATES_AVAILABLE') : 'NO_ELIGIBLE_CANDIDATE',
    workOrderId: id,
    currentTechnicianAssigned: assigned,
    currentAssignee: workOrder.assigned_to || null,
    overdue: Boolean(overdue),
    recommendedCandidate: ranked[0] || null,
    candidates: ranked,
    inventoryReadiness: {
      status: parts.length ? 'WORK_ORDER_PARTS_RECORDED' : 'UNKNOWN_REQUIREMENTS',
      recordedPartCount: parts.length,
      reservedPartCount: parts.filter((x) => x.status === 'reserved').length,
      consumedPartCount: parts.filter((x) => x.status === 'consumed').length,
      technicianFieldStock: 'NOT_LINKED_TO_TECHNICIAN_IDENTITY',
      note: 'Inventory model does not yet establish per-technician van stock.'
    },
    escalation: {
      recommended: Boolean(overdue || (workOrder.priority || '').toLowerCase() === 'critical'),
      reason: overdue ? 'DUE_DATE_PASSED' : ((workOrder.priority || '').toLowerCase() === 'critical' ? 'CRITICAL_PRIORITY' : null)
    },
    automaticExecution: false,
    humanApprovalRequired: true,
    governance: {
      automaticExecution: false,
      appointmentChanged: false,
      externalNotificationSent: false,
      mutationAllowed: false,
      note: 'Plan is advisory until explicit human approval invokes assignWorkOrder.'
    }
  };
}

function reassignmentPlan(store, ctx, workOrderId, reason) {
  const plan = buildFieldDispatchPlan(store, ctx, workOrderId);
  if (plan.status === 'NOT_DISPATCHABLE') return plan;
  return {
    ...plan,
    status: plan.candidates.length ? 'REASSIGNMENT_CANDIDATES' : 'REASSIGNMENT_NO_CANDIDATE',
    reassignmentReason: String(reason || 'delay_or_failure').slice(0, 120),
    humanApprovalRequired: true,
    automaticExecution: false
  };
}

module.exports = { buildFieldDispatchPlan, reassignmentPlan, rankCandidates, skillMatchScore, haversineKm };
