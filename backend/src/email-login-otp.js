'use strict';

const crypto = require('node:crypto');

const OTP_TTL_MS = 10 * 60 * 1000;
const OTP_RESEND_COOLDOWN_MS = 60 * 1000;
const OTP_MAX_ATTEMPTS = 5;

function normalizeEmail(value) {
  return String(value || '').trim().toLowerCase();
}

function validEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function codeDigest(email, code, secret) {
  return crypto.createHmac('sha256', secret)
    .update(normalizeEmail(email) + ':' + String(code))
    .digest('hex');
}

function safeEqualHex(left, right) {
  if (!/^[a-f0-9]{64}$/i.test(String(left || '')) ||
      !/^[a-f0-9]{64}$/i.test(String(right || ''))) return false;
  return crypto.timingSafeEqual(Buffer.from(left, 'hex'), Buffer.from(right, 'hex'));
}

function createEmailOtp({ db, sendEmail, secret, clock = () => Date.now() }) {
  if (!db || typeof db.prepare !== 'function') throw new Error('OTP_DATABASE_REQUIRED');
  if (typeof sendEmail !== 'function') throw new Error('OTP_EMAIL_ADAPTER_REQUIRED');
  if (typeof secret !== 'string' || Buffer.byteLength(secret) < 32) throw new Error('OTP_SECRET_MIN_32_BYTES_REQUIRED');

  function issue(rawEmail, ipKey = '') {
    const email = normalizeEmail(rawEmail);
    if (!validEmail(email)) throw new Error('OTP_REQUEST_ACCEPTED');
    const now = clock();
    const prior = db.prepare('SELECT created_at FROM email_login_otps WHERE email=?').get(email);
    if (prior && now - Date.parse(prior.created_at) < OTP_RESEND_COOLDOWN_MS) {
      throw new Error('OTP_RESEND_RATE_LIMITED');
    }
    const code = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
    const createdAt = new Date(now).toISOString();
    const expiresAt = new Date(now + OTP_TTL_MS).toISOString();
    const digest = codeDigest(email, code, secret);
    const ipDigest = crypto.createHash('sha256').update(String(ipKey)).digest('hex');
    db.prepare(`INSERT INTO email_login_otps
      (email, code_hash, expires_at, attempts, created_at, consumed_at, request_ip_hash)
      VALUES (?, ?, ?, 0, ?, NULL, ?)
      ON CONFLICT(email) DO UPDATE SET code_hash=excluded.code_hash,
      expires_at=excluded.expires_at, attempts=0, created_at=excluded.created_at,
      consumed_at=NULL, request_ip_hash=excluded.request_ip_hash`)
      .run(email, digest, expiresAt, createdAt, ipDigest);
    return Promise.resolve(sendEmail({
      to: email,
      subject: 'Your OpsCore sign-in code',
      text: 'Your OpsCore sign-in code is ' + code + '. It expires in 10 minutes. If you did not request it, ignore this message.'
    })).catch(error => {
      db.prepare('UPDATE email_login_otps SET consumed_at=? WHERE email=? AND code_hash=?')
        .run(new Date(clock()).toISOString(), email, digest);
      throw error;
    }).then(() => ({ accepted: true }));
  }

  function consume(rawEmail, rawCode) {
    const email = normalizeEmail(rawEmail);
    const code = String(rawCode || '').trim();
    if (!validEmail(email) || !/^\d{6}$/.test(code)) return false;
    const row = db.prepare('SELECT code_hash, expires_at, attempts, consumed_at FROM email_login_otps WHERE email=?').get(email);
    if (!row || row.consumed_at || Date.parse(row.expires_at) <= clock() || Number(row.attempts) >= OTP_MAX_ATTEMPTS) return false;
    const expected = codeDigest(email, code, secret);
    if (!safeEqualHex(row.code_hash, expected)) {
      db.prepare('UPDATE email_login_otps SET attempts=attempts+1 WHERE email=? AND consumed_at IS NULL AND attempts<?')
        .run(email, OTP_MAX_ATTEMPTS);
      return false;
    }
    const result = db.prepare('UPDATE email_login_otps SET consumed_at=? WHERE email=? AND code_hash=? AND consumed_at IS NULL AND expires_at>? AND attempts<?')
      .run(new Date(clock()).toISOString(), email, expected, new Date(clock()).toISOString(), OTP_MAX_ATTEMPTS);
    return Number(result?.changes || 0) === 1;
  }

  return Object.freeze({ issue, consume });
}

module.exports = { createEmailOtp, normalizeEmail, validEmail, codeDigest, OTP_TTL_MS, OTP_MAX_ATTEMPTS };
