'use strict';
/**
 * QR-based user login challenge: short-lived token bound to tenant + device.
 * Distinct from opscore://server config QR used for mobile base URL.
 */
const crypto = require('node:crypto');

function createLoginChallenge(store, ctxless, input = {}) {
  const organizationId = String(input.organizationId || '').trim();
  if (!organizationId) throw Object.assign(new Error('ORGANIZATION_REQUIRED'), { code: 'ORGANIZATION_REQUIRED' });
  const deviceFingerprint = String(input.deviceFingerprint || '').slice(0, 128) || null;
  const id = 'qrl_' + crypto.randomBytes(10).toString('hex');
  const secret = crypto.randomBytes(24).toString('base64url');
  const expiresAt = new Date(Date.now() + 2 * 60 * 1000).toISOString();
  const rec = {
    id,
    organizationId,
    secretHash: crypto.createHash('sha256').update(secret).digest('hex'),
    deviceFingerprint,
    status: 'pending',
    userId: null,
    expiresAt,
    createdAt: new Date().toISOString()
  };
  store.__qrLogins = store.__qrLogins || new Map();
  store.__qrLogins.set(id, rec);
  return {
    challengeId: id,
    qrPayload: `opscore://login/${id}?c=${secret}`,
    expiresAt,
    status: 'pending'
  };
}

function approveLoginChallenge(store, ctx, challengeId, secret) {
  if (!ctx || !ctx.organizationId || !ctx.userId) throw new Error('AUTHENTICATED_TENANT_REQUIRED');
  const rec = (store.__qrLogins || new Map()).get(challengeId);
  if (!rec) throw Object.assign(new Error('QR_CHALLENGE_NOT_FOUND'), { code: 'QR_CHALLENGE_NOT_FOUND' });
  if (rec.organizationId !== ctx.organizationId) throw Object.assign(new Error('QR_TENANT_MISMATCH'), { code: 'QR_TENANT_MISMATCH' });
  if (rec.status !== 'pending') throw Object.assign(new Error('QR_CHALLENGE_NOT_PENDING'), { code: 'QR_CHALLENGE_NOT_PENDING' });
  if (new Date(rec.expiresAt).getTime() < Date.now()) {
    rec.status = 'expired';
    throw Object.assign(new Error('QR_CHALLENGE_EXPIRED'), { code: 'QR_CHALLENGE_EXPIRED' });
  }
  const hash = crypto.createHash('sha256').update(String(secret || '')).digest('hex');
  if (hash !== rec.secretHash) throw Object.assign(new Error('QR_SECRET_INVALID'), { code: 'QR_SECRET_INVALID' });
  rec.status = 'approved';
  rec.userId = ctx.userId;
  rec.approvedAt = new Date().toISOString();
  return { challengeId, status: 'approved', userId: ctx.userId, organizationId: ctx.organizationId };
}

function consumeLoginChallenge(store, challengeId, secret, deviceFingerprint) {
  const rec = (store.__qrLogins || new Map()).get(challengeId);
  if (!rec) throw Object.assign(new Error('QR_CHALLENGE_NOT_FOUND'), { code: 'QR_CHALLENGE_NOT_FOUND' });
  if (rec.status !== 'approved') throw Object.assign(new Error('QR_NOT_APPROVED'), { code: 'QR_NOT_APPROVED' });
  if (new Date(rec.expiresAt).getTime() < Date.now()) {
    rec.status = 'expired';
    throw Object.assign(new Error('QR_CHALLENGE_EXPIRED'), { code: 'QR_CHALLENGE_EXPIRED' });
  }
  const hash = crypto.createHash('sha256').update(String(secret || '')).digest('hex');
  if (hash !== rec.secretHash) throw Object.assign(new Error('QR_SECRET_INVALID'), { code: 'QR_SECRET_INVALID' });
  if (rec.deviceFingerprint && deviceFingerprint && rec.deviceFingerprint !== deviceFingerprint) {
    throw Object.assign(new Error('QR_DEVICE_MISMATCH'), { code: 'QR_DEVICE_MISMATCH' });
  }
  rec.status = 'consumed';
  rec.consumedAt = new Date().toISOString();
  return {
    organizationId: rec.organizationId,
    userId: rec.userId,
    sessionHint: crypto.createHash('sha256').update(`${rec.id}:${rec.userId}:${rec.consumedAt}`).digest('hex').slice(0, 32)
  };
}

module.exports = { createLoginChallenge, approveLoginChallenge, consumeLoginChallenge };
