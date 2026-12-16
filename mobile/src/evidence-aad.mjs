export function evidenceAad(scope, workOrderId, itemId) {
  const tenantScope = String(scope || 'anonymous');
  const workOrder = String(workOrderId || '');
  const id = String(itemId || '');
  if (!tenantScope || !workOrder || !id) throw new Error('LOCAL_EVIDENCE_IDENTITY_INVALID');
  return `${tenantScope}|${workOrder}|${id}`;
}

export function assertEvidenceAad(record, scope, workOrderId, itemId) {
  const expected = evidenceAad(scope, workOrderId, itemId);
  if (!record || record.aad !== expected) throw new Error('LOCAL_EVIDENCE_SCOPE_MISMATCH');
  return expected;
}
