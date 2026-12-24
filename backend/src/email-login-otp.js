'use strict';

const crypto = require('node:crypto');

const OTP_TTL_MS = 10 * 60 * 1000;
const OTP_RESEND_COOLDOWN_MS = 60 * 1000;
const OTP_MAX_ATTEMPTS = 5;
const OTP_IP_WINDOW_MS = 15 * 60 * 1000;
const OTP_IP_MAX_REQUESTS = 20;
const OTP_EMAIL_WINDOW_MS = 15 * 60 * 1000;
const OTP_EMAIL_MAX_REQUESTS = 8;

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

function bucketKey(kind, value) {
  return kind + ':' + crypto.createHash('sha256').update(String(value || '')).digest('hex').slice(0, 32);
}

function ensureEmailOtpSchema(db) {
  if (!db || typeof db.exec !== 'function') throw new Error('OTP_DATABASE_REQUIRED');
  db.exec(`
CREATE TABLE IF NOT EXISTS email_login_otps (
  email TEXT PRIMARY KEY,
  code_hash TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  consumed_at TEXT,
  request_ip_hash TEXT
);
CREATE TABLE IF NOT EXISTS email_login_otp_rate (
  bucket TEXT PRIMARY KEY,
  window_started_at TEXT NOT NULL,
  request_count INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_email_login_otps_expires ON email_login_otps(expires_at);
`);
}

function createEmailOtp({ db, sendEmail, secret, clock = () => Date.now(), userExists = null, ensureSchema = true }) {
  if (!db || typeof db.prepare !== 'function') throw new Error('OTP_DATABASE_REQUIRED');
  if (typeof sendEmail !== 'function') throw new Error('OTP_EMAIL_ADAPTER_REQUIRED');
  if (typeof secret !== 'string' || Buffer.byteLength(secret) < 32) throw new Error('OTP_SECRET_MIN_32_BYTES_REQUIRED');
  if (ensureSchema) ensureEmailOtpSchema(db);

  function enforceRate(bucket, windowMs, maxCount, now) {
    // One conditional UPSERT makes the counter and its limit decision atomic
    // across independent PostgreSQL connections/serverless instances.
    const nowIso = new Date(now).toISOString();
    const cutoff = new Date(now - windowMs).toISOString();
    const row = db.prepare(`
      INSERT INTO email_login_otp_rate (bucket, window_started_at, request_count)
      VALUES (?, ?, 1)
      ON CONFLICT(bucket) DO UPDATE SET
        window_started_at = CASE
          WHEN email_login_otp_rate.window_started_at <= ? THEN excluded.window_started_at
          ELSE email_login_otp_rate.window_started_at
        END,
        request_count = CASE
          WHEN email_login_otp_rate.window_started_at <= ? THEN 1
          ELSE email_login_otp_rate.request_count + 1
        END
      WHERE email_login_otp_rate.window_started_at <= ?
         OR email_login_otp_rate.request_count < ?
      RETURNING request_count
    `).get(bucket, nowIso, cutoff, cutoff, cutoff, maxCount);
    if (!row) throw new Error('OTP_RATE_LIMITED');
  }

  function issue(rawEmail, ipKey = '') {
    try {
    const email = normalizeEmail(rawEmail);
    // Enumeration-safe: invalid syntax still returns accepted.
    if (!validEmail(email)) {
      return Promise.resolve({ accepted: true });
    }
    const now = clock();
    const ip = String(ipKey || '').slice(0, 128);
    enforceRate(bucketKey('ip', ip || 'unknown'), OTP_IP_WINDOW_MS, OTP_IP_MAX_REQUESTS, now);
    enforceRate(bucketKey('email', email), OTP_EMAIL_WINDOW_MS, OTP_EMAIL_MAX_REQUESTS, now);

    // Resolve account eligibility before persisting a challenge. If the lookup
    // fails, propagate the database error and avoid leaving an unsent OTP that
    // would trigger the resend cooldown.
    const exists = typeof userExists === 'function' ? !!userExists(email) : true;
    if (!exists) {
      // Enumeration-safe response; unknown/inactive accounts receive no email.
      return Promise.resolve({ accepted: true });
    }

    const code = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
    const createdAt = new Date(now).toISOString();
    const expiresAt = new Date(now + OTP_TTL_MS).toISOString();
    const digest = codeDigest(email, code, secret);
    const ipDigest = crypto.createHash('sha256').update(ip || 'unknown').digest('hex');

    // Enforce resend cooldown in the same atomic write that rotates the code.
    // A concurrent request sees the committed created_at and returns no row,
    // so it cannot send another email or invalidate the first request's code.
    const challenge = db.prepare(`INSERT INTO email_login_otps
      (email, code_hash, expires_at, attempts, created_at, consumed_at, request_ip_hash)
      VALUES (?, ?, ?, 0, ?, NULL, ?)
      ON CONFLICT(email) DO UPDATE SET code_hash=excluded.code_hash,
      expires_at=excluded.expires_at, attempts=0, created_at=excluded.created_at,
      consumed_at=NULL, request_ip_hash=excluded.request_ip_hash
      WHERE email_login_otps.created_at <= ?
      RETURNING email`)
      .get(email, digest, expiresAt, createdAt, ipDigest,
        new Date(now - OTP_RESEND_COOLDOWN_MS).toISOString());
    if (!challenge) {
      // Uniform acceptance prevents account enumeration through resend timing.
      return Promise.resolve({ accepted: true });
    }

    return Promise.resolve(sendEmail({
      to: email,
      subject: 'Your OpsCore sign-in code',
      text: 'Your OpsCore sign-in code is ' + code + '. It expires in 10 minutes. If you did not request this, ignore this message.'
    })).then(() => ({ accepted: true }), (error) => {
      // Invalidate challenge if mail delivery failed so a stuck hash cannot be guessed later.
      db.prepare('UPDATE email_login_otps SET consumed_at=? WHERE email=? AND code_hash=? AND consumed_at IS NULL')
        .run(new Date(clock()).toISOString(), email, digest);
      const err = new Error('OTP_EMAIL_DELIVERY_FAILED');
      err.cause = error;
      throw err;
    });
    } catch (e) {
      if (e && (e.message === 'OTP_RATE_LIMITED' || e.message === 'OTP_RESEND_RATE_LIMITED')) {
        return Promise.reject(Object.assign(e, { code: e.message }));
      }
      return Promise.reject(e);
    }
  }

  function consume(rawEmail, rawCode) {
    const email = normalizeEmail(rawEmail);
    const code = String(rawCode || '').trim();
    if (!validEmail(email) || !/^\d{6}$/.test(code)) return false;
    const row = db.prepare(
      'SELECT code_hash, expires_at, attempts, consumed_at FROM email_login_otps WHERE email=?'
    ).get(email);
    if (!row || row.consumed_at || Date.parse(row.expires_at) <= clock() || Number(row.attempts) >= OTP_MAX_ATTEMPTS) {
      return false;
    }
    const expected = codeDigest(email, code, secret);
    if (!safeEqualHex(row.code_hash, expected)) {
      db.prepare(
        'UPDATE email_login_otps SET attempts=attempts+1 WHERE email=? AND consumed_at IS NULL AND attempts<?'
      ).run(email, OTP_MAX_ATTEMPTS);
      return false;
    }
    const result = db.prepare(
      'UPDATE email_login_otps SET consumed_at=? WHERE email=? AND code_hash=? AND consumed_at IS NULL AND expires_at>? AND attempts<?'
    ).run(
      new Date(clock()).toISOString(),
      email,
      expected,
      new Date(clock()).toISOString(),
      OTP_MAX_ATTEMPTS
    );
    return Number(result && result.changes || 0) === 1;
  }

  function cleanupExpired(nowMs = clock()) {
    const cutoff = new Date(nowMs).toISOString();
    const otps = db.prepare(
      'DELETE FROM email_login_otps WHERE (expires_at < ? AND consumed_at IS NOT NULL) OR (expires_at < ? AND consumed_at IS NULL AND attempts >= ?)'
    ).run(cutoff, cutoff, OTP_MAX_ATTEMPTS);
    // Rate buckets older than 2 windows
    const rateCutoff = new Date(nowMs - OTP_IP_WINDOW_MS * 2).toISOString();
    db.prepare('DELETE FROM email_login_otp_rate WHERE window_started_at < ?').run(rateCutoff);
    return { removedChallenges: Number(otps && otps.changes || 0) };
  }

  return Object.freeze({ issue, consume, cleanupExpired, ensureSchema: ensureEmailOtpSchema });
}

module.exports = {
  createEmailOtp,
  ensureEmailOtpSchema,
  normalizeEmail,
  validEmail,
  codeDigest,
  OTP_TTL_MS,
  OTP_MAX_ATTEMPTS,
  OTP_RESEND_COOLDOWN_MS
};
