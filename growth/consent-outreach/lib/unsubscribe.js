'use strict';

const crypto = require('node:crypto');
const { codedError, normalizeEmail } = require('./consent');

const UNSUBSCRIBE_TTL_MS = 365 * 24 * 60 * 60 * 1000;

function signUnsubscribeToken(email, secret, options = {}) {
  if (!secret) throw codedError('UNSUBSCRIBE_SIGNING_SECRET_MISSING');
  const now = options.now == null ? Date.now() : options.now;
  const ttl = options.ttlMs == null ? UNSUBSCRIBE_TTL_MS : options.ttlMs;
  const payload = Buffer.from(JSON.stringify({ u: normalizeEmail(email), p: 'unsub', x: now + ttl })).toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyUnsubscribeToken(token, secret, options = {}) {
  const now = options.now == null ? Date.now() : options.now;
  const parts = String(token || '').split('.');
  if (parts.length !== 2) return { ok: false, code: 'TOKEN_MALFORMED' };
  const [payload, sig] = parts;
  const expected = crypto.createHmac('sha256', secret).update(payload).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return { ok: false, code: 'TOKEN_BAD_SIGNATURE' };
  let data;
  try {
    data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
  } catch {
    return { ok: false, code: 'TOKEN_BAD_PAYLOAD' };
  }
  if (!data || typeof data.x !== 'number') return { ok: false, code: 'TOKEN_BAD_PAYLOAD' };
  if (data.p !== 'unsub') return { ok: false, code: 'TOKEN_WRONG_PURPOSE' };
  if (data.x < now) return { ok: false, code: 'TOKEN_EXPIRED' };
  return { ok: true, email: normalizeEmail(data.u) };
}

function buildUnsubscribeUrl(baseUrl, email, secret, options = {}) {
  const base = String(baseUrl || '').replace(/\/+$/, '');
  return `${base}/api/unsubscribe?t=${signUnsubscribeToken(email, secret, options)}`;
}

module.exports = { UNSUBSCRIBE_TTL_MS, signUnsubscribeToken, verifyUnsubscribeToken, buildUnsubscribeUrl };
