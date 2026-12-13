'use strict';
/**
 * Dual-control key custody registry — stores only role assignments and
 * SHA-256 fingerprints of key material, never secret bytes.
 */
const crypto = require('node:crypto');

const ROLES = Object.freeze(['primary', 'alternate', 'witness']);

function fingerprint(material) {
  return crypto.createHash('sha256').update(String(material || ''), 'utf8').digest('hex');
}

function createRegistry(store, ctx, policy = {}) {
  if (!ctx || !ctx.organizationId) throw Object.assign(new Error('AUTHENTICATED_TENANT_REQUIRED'), { code: 'AUTHENTICATED_TENANT_REQUIRED' });
  const id = 'kcr_' + crypto.randomBytes(8).toString('hex');
  const rec = {
    id,
    organizationId: ctx.organizationId,
    status: 'active',
    requireDualControl: policy.requireDualControl !== false,
    roles: {
      primary: null,
      alternate: null,
      witness: null
    },
    keys: {},
    recoveryDrills: [],
    createdAt: new Date().toISOString(),
    createdBy: ctx.userId
  };
  store.__custody = store.__custody || new Map();
  store.__custody.set(`${ctx.organizationId}:${id}`, rec);
  return { ...rec, roles: { ...rec.roles }, keys: { ...rec.keys } };
}

function assignRole(store, ctx, registryId, role, userId) {
  const rec = must(store, ctx, registryId);
  if (!ROLES.includes(role)) throw Object.assign(new Error('CUSTODY_ROLE_INVALID'), { code: 'CUSTODY_ROLE_INVALID' });
  if (!userId) throw Object.assign(new Error('CUSTODY_USER_REQUIRED'), { code: 'CUSTODY_USER_REQUIRED' });
  // primary and alternate must differ
  if (role === 'alternate' && rec.roles.primary === userId) {
    throw Object.assign(new Error('CUSTODY_SEGREGATION_VIOLATION'), { code: 'CUSTODY_SEGREGATION_VIOLATION' });
  }
  if (role === 'primary' && rec.roles.alternate === userId) {
    throw Object.assign(new Error('CUSTODY_SEGREGATION_VIOLATION'), { code: 'CUSTODY_SEGREGATION_VIOLATION' });
  }
  rec.roles[role] = String(userId);
  rec.updatedAt = new Date().toISOString();
  return snapshot(rec);
}

function registerKeyFingerprint(store, ctx, registryId, keyName, materialOrFingerprint, opts = {}) {
  const rec = must(store, ctx, registryId);
  const name = String(keyName || '').slice(0, 64);
  if (!name) throw Object.assign(new Error('KEY_NAME_REQUIRED'), { code: 'KEY_NAME_REQUIRED' });
  const fp = opts.alreadyHashed
    ? String(materialOrFingerprint).toLowerCase()
    : fingerprint(materialOrFingerprint);
  if (!/^[0-9a-f]{64}$/.test(fp)) throw Object.assign(new Error('KEY_FINGERPRINT_INVALID'), { code: 'KEY_FINGERPRINT_INVALID' });
  rec.keys[name] = {
    fingerprint: fp,
    registeredBy: ctx.userId,
    registeredAt: new Date().toISOString(),
    algorithm: String(opts.algorithm || 'sha256'),
    purpose: String(opts.purpose || 'backup-encryption').slice(0, 80)
  };
  return snapshot(rec);
}

/**
 * Dual-control recovery authorization: primary + alternate must both approve
 * within the same ceremony id. Witness is recorded but optional unless required.
 */
function startRecoveryCeremony(store, ctx, registryId, keyName) {
  const rec = must(store, ctx, registryId);
  if (!rec.keys[keyName]) throw Object.assign(new Error('KEY_NOT_REGISTERED'), { code: 'KEY_NOT_REGISTERED' });
  const ceremonyId = 'cer_' + crypto.randomBytes(8).toString('hex');
  const ceremony = {
    id: ceremonyId,
    keyName,
    status: 'pending',
    approvals: {},
    createdAt: new Date().toISOString(),
    expiresAt: new Date(Date.now() + 30 * 60 * 1000).toISOString()
  };
  rec.__ceremonies = rec.__ceremonies || {};
  rec.__ceremonies[ceremonyId] = ceremony;
  return { ...ceremony };
}

function approveRecovery(store, ctx, registryId, ceremonyId, role) {
  const rec = must(store, ctx, registryId);
  const ceremony = (rec.__ceremonies || {})[ceremonyId];
  if (!ceremony) throw Object.assign(new Error('CEREMONY_NOT_FOUND'), { code: 'CEREMONY_NOT_FOUND' });
  if (ceremony.status !== 'pending') throw Object.assign(new Error('CEREMONY_NOT_PENDING'), { code: 'CEREMONY_NOT_PENDING' });
  if (new Date(ceremony.expiresAt).getTime() < Date.now()) {
    ceremony.status = 'expired';
    throw Object.assign(new Error('CEREMONY_EXPIRED'), { code: 'CEREMONY_EXPIRED' });
  }
  if (!ROLES.includes(role)) throw Object.assign(new Error('CUSTODY_ROLE_INVALID'), { code: 'CUSTODY_ROLE_INVALID' });
  if (rec.roles[role] !== ctx.userId) {
    throw Object.assign(new Error('CUSTODY_ROLE_MISMATCH'), { code: 'CUSTODY_ROLE_MISMATCH' });
  }
  ceremony.approvals[role] = { userId: ctx.userId, at: new Date().toISOString() };
  const need = rec.requireDualControl ? ['primary', 'alternate'] : ['primary'];
  const ok = need.every((r) => ceremony.approvals[r]);
  if (ok) {
    ceremony.status = 'authorized';
    ceremony.authorizedAt = new Date().toISOString();
    rec.recoveryDrills.push({
      ceremonyId,
      keyName: ceremony.keyName,
      authorizedAt: ceremony.authorizedAt,
      approvers: { ...ceremony.approvals }
    });
  }
  return { ...ceremony, approvals: { ...ceremony.approvals } };
}

function must(store, ctx, registryId) {
  if (!ctx || !ctx.organizationId) throw Object.assign(new Error('AUTHENTICATED_TENANT_REQUIRED'), { code: 'AUTHENTICATED_TENANT_REQUIRED' });
  const rec = (store.__custody || new Map()).get(`${ctx.organizationId}:${registryId}`);
  if (!rec) throw Object.assign(new Error('CUSTODY_REGISTRY_NOT_FOUND'), { code: 'CUSTODY_REGISTRY_NOT_FOUND' });
  return rec;
}

function snapshot(rec) {
  return {
    id: rec.id,
    organizationId: rec.organizationId,
    status: rec.status,
    requireDualControl: rec.requireDualControl,
    roles: { ...rec.roles },
    keys: { ...rec.keys },
    recoveryDrillCount: (rec.recoveryDrills || []).length,
    createdAt: rec.createdAt
  };
}

module.exports = {
  ROLES,
  fingerprint,
  createRegistry,
  assignRole,
  registerKeyFingerprint,
  startRecoveryCeremony,
  approveRecovery
};
