'use strict';
/**
 * Newsletter consent plane (double opt-in + suppression + send queue).
 *
 * Design rules (same honesty as adapters/notifications.js):
 * - No bulk send without prior consent: only status='confirmed' and never suppressed.
 * - Tokens are single-purpose, opaque and stored hashed (sha256 hex, 64 chars).
 * - Expired confirmations never promote a subscriber.
 * - Missing database helper -> fail-closed via explicit error codes, never a silent no-op.
 */

const crypto = require('node:crypto');

const MAX_EMAIL_LENGTH = 320;
const EMAIL_RE = /^[a-z0-9._%+#-]{1,64}@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/;
const CONFIRM_TTL_MS = 24 * 60 * 60 * 1000;

function fail(code, message) {
  const err = new Error(message || code);
  err.code = code;
  return err;
}

function normalizeEmail(input) {
  const value = String(input == null ? '' : input).trim().toLowerCase();
  if (!value || value.length > MAX_EMAIL_LENGTH || !EMAIL_RE.test(value)) {
    throw fail('NEWSLETTER_EMAIL_INVALID', 'A valid email address is required.');
  }
  return value;
}

function sha256Hex(value) {
  return crypto.createHash('sha256').update(String(value)).digest('hex');
}

function newToken() {
  return crypto.randomBytes(32).toString('base64url');
}

function tokenHash(token) {
  if (!token) throw fail('NEWSLETTER_TOKEN_MISSING');
  return sha256Hex('opscore.newsletter:' + String(token));
}

function confirmExpiresAt(now = Date.now()) {
  return new Date(now + CONFIRM_TTL_MS).toISOString();
}

/** Decision layer mirrored by public.opscore_newsletter_confirm(). */
function confirmDecision(row, token, now = Date.now()) {
  if (!row) return 'token_not_found';
  if (!token || row.confirm_token_hash !== tokenHash(token)) return 'token_not_found';
  if (row.status === 'confirmed') return 'already_confirmed';
  if (row.status !== 'pending') return 'blocked_status';
  if (!row.confirm_expires_at || Date.parse(row.confirm_expires_at) <= now) return 'expired';
  return 'confirmed';
}

/** Decision layer mirrored by public.opscore_newsletter_signup(). */
function signupDecision(existingRow, suppressed, now = Date.now()) {
  if (suppressed) return 'suppressed';
  if (!existingRow) return 'pending';
  if (existingRow.status === 'confirmed') return 'already_confirmed';
  if (existingRow.status === 'pending') {
    const expired = !existingRow.confirm_expires_at || Date.parse(existingRow.confirm_expires_at) <= now;
    return expired ? 'reconfirm_expired' : 'confirmation_pending';
  }
  return 'blocked_status';
}

function unsubscribeDecision(row, token) {
  if (!row) return 'token_not_found';
  if (!token || row.unsubscribe_token_hash !== tokenHash(token)) return 'token_not_found';
  return 'unsubscribed';
}

/** Only confirmed and never suppressed rows may be queued or sent. */
function sendDecision(row, suppressed) {
  if (!row || !row.email) return 'subscriber_missing';
  if (suppressed) return 'suppressed';
  if (row.status !== 'confirmed') return 'not_confirmed';
  return 'sendable';
}

function listUnsubscribeHeaders({ unsubscribeUrl, postUrl }) {
  if (!unsubscribeUrl) throw fail('NEWSLETTER_UNSUBSCRIBE_URL_MISSING');
  const headers = { 'List-Unsubscribe': postUrl ? `<${unsubscribeUrl}>, <${postUrl}>` : `<${unsubscribeUrl}>` };
  if (postUrl) headers['List-Unsubscribe-Post'] = 'List-Unsubscribe=One-Click';
  return headers;
}

function buildConfirmUrl(baseUrl, token) {
  if (!baseUrl) throw fail('NEWSLETTER_BASE_URL_MISSING');
  return `${String(baseUrl).replace(/\/+$/, '')}/api/v1/newsletter/confirm?token=${encodeURIComponent(token)}`;
}

function buildUnsubscribeUrl(baseUrl, token) {
  if (!baseUrl) throw fail('NEWSLETTER_BASE_URL_MISSING');
  return `${String(baseUrl).replace(/\/+$/, '')}/api/v1/newsletter/unsubscribe?token=${encodeURIComponent(token)}`;
}

/** HMAC-signed unsubscribe token carried in every outbound list message. */
function signUnsubscribeToken(email, secret) {
  if (!secret) throw fail('NEWSLETTER_SIGNING_SECRET_MISSING');
  const normalised = normalizeEmail(email);
  const payload = Buffer.from(normalised, 'utf8').toString('base64url');
  const mac = crypto.createHmac('sha256', String(secret)).update('opscore.newsletter.unsub.v1:' + normalised).digest('base64url');
  return `${payload}.${mac}`;
}

function verifySignedUnsubscribe(token, secret) {
  if (!secret) throw fail('NEWSLETTER_SIGNING_SECRET_MISSING');
  const parts = String(token || '').split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) return { ok: false, email: '' };
  let email = '';
  try { email = Buffer.from(parts[0], 'base64url').toString('utf8'); } catch { return { ok: false, email: '' }; }
  let expected;
  try { expected = signUnsubscribeToken(email, secret).split('.')[1]; } catch { return { ok: false, email: '' }; }
  const a = Buffer.from(parts[1]); const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return { ok: false, email: '' };
  return { ok: true, email };
}

function buildSignedUnsubscribeUrl(baseUrl, email, secret) {
  return `${String(baseUrl).replace(/\/+$/, '')}/api/v1/newsletter/unsubscribe?token=${encodeURIComponent(signUnsubscribeToken(email, secret))}`;
}

/** Verify Resend/Svix webhook signatures over the exact raw request bytes. */
function verifyResendWebhook(rawBody, headers, secret, now = Date.now()) {
  if (!secret) return { ok: false, code: 'NEWSLETTER_WEBHOOK_SECRET_MISSING' };
  const id = String(headers && headers['svix-id'] || '').trim();
  const timestamp = String(headers && headers['svix-timestamp'] || '').trim();
  const signatureHeader = String(headers && headers['svix-signature'] || '').trim();
  if (!id || !timestamp || !signatureHeader) return { ok: false, code: 'NEWSLETTER_WEBHOOK_HEADERS_MISSING' };
  if (!/^[0-9]+$/.test(timestamp)) return { ok: false, code: 'NEWSLETTER_WEBHOOK_TIMESTAMP_INVALID' };
  const seconds = Number(timestamp);
  if (!Number.isSafeInteger(seconds) || Math.abs(Math.floor(now / 1000) - seconds) > 300) {
    return { ok: false, code: 'NEWSLETTER_WEBHOOK_TIMESTAMP_STALE' };
  }
  const encodedSecret = String(secret).startsWith('whsec_') ? String(secret).slice(6) : String(secret);
  let key;
  try { key = Buffer.from(encodedSecret, 'base64'); } catch { return { ok: false, code: 'NEWSLETTER_WEBHOOK_SECRET_INVALID' }; }
  if (!key.length) return { ok: false, code: 'NEWSLETTER_WEBHOOK_SECRET_INVALID' };
  const signed = Buffer.concat([Buffer.from(id + '.' + timestamp + '.', 'utf8'), Buffer.from(rawBody)]);
  const expected = crypto.createHmac('sha256', key).update(signed).digest('base64');
  const candidates = signatureHeader.split(/\\s+/).map(part => part.split(',')).filter(parts => parts.length === 2 && parts[0] === 'v1').map(parts => parts[1]);
  const expectedBytes = Buffer.from(expected);
  const valid = candidates.some(value => {
    const supplied = Buffer.from(value);
    return supplied.length === expectedBytes.length && crypto.timingSafeEqual(supplied, expectedBytes);
  });
  return valid ? { ok: true, id } : { ok: false, code: 'NEWSLETTER_WEBHOOK_SIGNATURE_INVALID' };
}

module.exports = {
  MAX_EMAIL_LENGTH,
  CONFIRM_TTL_MS,
  normalizeEmail,
  sha256Hex,
  newToken,
  tokenHash,
  confirmExpiresAt,
  confirmDecision,
  signupDecision,
  unsubscribeDecision,
  sendDecision,
  listUnsubscribeHeaders,
  buildConfirmUrl,
  buildUnsubscribeUrl,
  signUnsubscribeToken,
  verifySignedUnsubscribe,
  buildSignedUnsubscribeUrl,
  verifyResendWebhook
};
