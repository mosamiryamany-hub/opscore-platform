'use strict';
/**
 * Continuous zero-trust checks for session, device, tenant, and scope.
 * Fail-closed: any mismatch rejects the request context.
 */
const crypto = require('node:crypto');

function sha(v) {
  return crypto.createHash('sha256').update(String(v), 'utf8').digest('hex');
}

function verifyContinuous(ctx, requestMeta = {}, policy = {}) {
  const reasons = [];
  if (!ctx || !ctx.organizationId) reasons.push('MISSING_TENANT');
  if (!ctx || !ctx.userId) reasons.push('MISSING_USER');
  if (!ctx || !ctx.role) reasons.push('MISSING_ROLE');

  const maxAgeMs = Number(policy.maxSessionAgeMs || 12 * 60 * 60 * 1000);
  if (ctx && ctx.sessionIssuedAt) {
    const issued = new Date(ctx.sessionIssuedAt).getTime();
    if (!Number.isFinite(issued) || Date.now() - issued > maxAgeMs) reasons.push('SESSION_EXPIRED');
  }

  if (policy.requireDeviceBinding) {
    const expected = ctx && ctx.deviceFingerprint;
    const actual = requestMeta.deviceFingerprint;
    if (!expected || !actual || expected !== actual) reasons.push('DEVICE_BINDING_MISMATCH');
  }

  if (policy.requireIpBinding && ctx && ctx.boundIp) {
    if (!requestMeta.ip || requestMeta.ip !== ctx.boundIp) reasons.push('IP_BINDING_MISMATCH');
  }

  if (Array.isArray(policy.requiredScopes) && policy.requiredScopes.length) {
    const scopes = new Set(Array.isArray(ctx && ctx.scopes) ? ctx.scopes : []);
    for (const s of policy.requiredScopes) {
      if (!scopes.has(s)) reasons.push(`SCOPE_MISSING:${s}`);
    }
  }

  if (policy.tenantHash && ctx) {
    const h = sha(ctx.organizationId);
    if (h !== policy.tenantHash) reasons.push('TENANT_HASH_MISMATCH');
  }

  const ok = reasons.length === 0;
  return {
    ok,
    reasons,
    organizationId: ctx && ctx.organizationId || null,
    userId: ctx && ctx.userId || null,
    verifiedAt: new Date().toISOString()
  };
}

function assertContinuous(ctx, requestMeta, policy) {
  const result = verifyContinuous(ctx, requestMeta, policy);
  if (!result.ok) {
    const err = new Error('ZERO_TRUST_REJECTED');
    err.code = 'ZERO_TRUST_REJECTED';
    err.reasons = result.reasons;
    throw err;
  }
  return result;
}

module.exports = { verifyContinuous, assertContinuous, sha };
