'use strict';

const crypto = require('node:crypto');

const CONSENT_TEXT_VERSION = '2026-12-30-v1';
const CONSENT_TEXT =
  'I agree to receive occasional product and launch announcements about OpsCore Enterprise ' +
  '(by Yaman Mohamed) by email. I understand I can unsubscribe at any time with one click and ' +
  'that my address is used only for this purpose.';
const CONFIRM_TOKEN_TTL_MS = 72 * 60 * 60 * 1000;
const EMAIL_RE = /^[a-z0-9._%+'-]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/;

function codedError(code, detail) {
  const error = new Error(code);
  error.code = code;
  if (detail !== undefined) error.detail = detail;
  return error;
}

function normalizeEmail(value) {
  return String(value == null ? '' : value).trim().toLowerCase();
}

function isValidEmail(value) {
  const email = normalizeEmail(value);
  if (!email || email.length > 254) return false;
  const at = email.indexOf('@');
  if (at < 1 || at !== email.lastIndexOf('@')) return false;
  if (email.slice(0, at).length > 64) return false;
  return EMAIL_RE.test(email);
}

function sha256Hex(value) {
  return crypto.createHash('sha256').update(String(value)).digest('hex');
}

function consentTextSha256() {
  return sha256Hex(CONSENT_TEXT);
}

function hashIp(ip, salt) {
  return sha256Hex(`${salt || ''}|${String(ip || '')}`);
}

// A record can only be created when the visitor ticked the box themselves.
// `consent: true` is the boolean the form sends for a checked, un-prechecked input.
function buildConsentRecord(input, options = {}) {
  const now = options.now ? options.now() : new Date();
  const source = input || {};
  const email = normalizeEmail(source.email);
  if (!isValidEmail(email)) throw codedError('CONSENT_INVALID_EMAIL');
  if (source.consent !== true) throw codedError('CONSENT_NOT_GIVEN');
  const company = String(source.company == null ? '' : source.company).trim();
  if (company.length < 2) throw codedError('CONSENT_COMPANY_REQUIRED');

  const record = {
    id: `cns_${crypto.randomUUID()}`,
    email,
    company: company.slice(0, 160),
    name: String(source.name == null ? '' : source.name).trim().slice(0, 120),
    locale: String(source.locale || 'en').slice(0, 16),
    consentTextVersion: CONSENT_TEXT_VERSION,
    consentTextSha256: consentTextSha256(),
    sourceUrl: String(source.sourceUrl || '').slice(0, 500),
    ipHash: hashIp(source.ip, options.ipSalt),
    userAgent: String(source.userAgent || '').slice(0, 300),
    status: 'pending',
    createdAt: now.toISOString(),
    confirmedAt: null,
    withdrawnAt: null
  };

  record.evidenceSha256 = sha256Hex([
    record.email,
    record.consentTextSha256,
    record.consentTextVersion,
    record.createdAt,
    record.sourceUrl,
    record.ipHash
  ].join('|'));

  return record;
}

function markConfirmed(record, at) {
  if (!record) throw codedError('CONSENT_RECORD_MISSING');
  return { ...record, status: 'confirmed', confirmedAt: at || new Date().toISOString() };
}

function markWithdrawn(record, at) {
  if (!record) throw codedError('CONSENT_RECORD_MISSING');
  return { ...record, status: 'withdrawn', withdrawnAt: at || new Date().toISOString() };
}

function signConfirmToken(record, secret, options = {}) {
  if (!secret) throw codedError('CONSENT_SIGNING_SECRET_MISSING');
  const now = options.now == null ? Date.now() : options.now;
  const ttl = options.ttlMs == null ? CONFIRM_TOKEN_TTL_MS : options.ttlMs;
  const payload = Buffer.from(JSON.stringify({ e: record.email, i: record.id, x: now + ttl })).toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyConfirmToken(token, secret, options = {}) {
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
  if (data.x < now) return { ok: false, code: 'TOKEN_EXPIRED' };
  return { ok: true, email: normalizeEmail(data.e), consentId: data.i || null };
}

module.exports = {
  CONSENT_TEXT,
  CONSENT_TEXT_VERSION,
  CONFIRM_TOKEN_TTL_MS,
  codedError,
  normalizeEmail,
  isValidEmail,
  sha256Hex,
  consentTextSha256,
  hashIp,
  buildConsentRecord,
  markConfirmed,
  markWithdrawn,
  signConfirmToken,
  verifyConfirmToken
};
