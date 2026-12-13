'use strict';

function buildFieldDispatchPlan(store, ctx, workOrderId, options = {}) {
  if (!ctx || !ctx.organizationId || !ctx.userId) throw new Error('AUTHENTICATED_TENANT_REQUIRED');
  const id = String(workOrderId || '').trim();
  if (!id || id.length > 128) throw new Error('WORK_ORDER_ID_INVALID');
  const workOrder = store.getWorkOrder(ctx, id);
  const terminal = ['completed', 'cancelled'].includes(String(workOrder.status || '').toLowerCase());
  if (terminal) {
    return {
      schemaVersion: 'opscore.field-dispatch-plan.v1',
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
  const ranked = candidates.slice(0, 50).map((candidate, index) => ({
    rank: index + 1,
    technicianId: candidate.user_id || candidate.technicianId || null,
    skills: Array.isArray(candidate.skills) ? candidate.skills.map(x => x.skill).filter(Boolean) : [],
    distanceKm: Number.isFinite(candidate.distanceKm) ? candidate.distanceKm : null,
    activeAppointments: candidate.activeAppointments == null ? null : (Number.isFinite(Number(candidate.activeAppointments)) ? Number(candidate.activeAppointments) : null),
    rankingBasis: ['existing tenant-scoped skill filter', 'persisted appointment conflict count', 'straight-line distance when coordinates exist']
  }));
  const assigned = Boolean(workOrder.assigned_to);
  return {
    schemaVersion: 'opscore.field-dispatch-plan.v1',
    status: ranked.length ? (assigned ? 'REASSIGNMENT_REVIEW' : 'CANDIDATES_AVAILABLE') : 'NO_ELIGIBLE_CANDIDATE',
    workOrderId: id,
    currentTechnicianAssigned: assigned,
    recommendedCandidate: ranked[0] || null,
    candidates: ranked,
    inventoryReadiness: {
      status: parts.length ? 'WORK_ORDER_PARTS_RECORDED' : 'UNKNOWN_REQUIREMENTS',
      recordedPartCount: parts.length,
      reservedPartCount: parts.filter(x => x.status === 'reserved').length,
      consumedPartCount: parts.filter(x => x.status === 'consumed').length,
      technicianFieldStock: 'NOT_LINKED_TO_TECHNICIAN_IDENTITY',
      note: 'The current inventory model does not establish per-technician van stock or a complete bill of materials; no stock sufficiency is inferred.'
    },
    governance: {
      automaticExecution: false,
      humanApprovalRequired: true,
      externalNotificationSent: false,
      appointmentChanged: false,
      reason: 'This planner composes existing tenant-scoped dispatch evidence. Reassignment, route execution and customer notification remain separate governed actions.'
    },
    evidence: {
      candidateSource: 'store.dispatchCandidates',
      inventorySource: 'store.listWorkOrderParts',
      computedAt: new Date().toISOString()
    }
  };
}

module.exports = { buildFieldDispatchPlan };
