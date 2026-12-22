'use strict';
// Owner-approval gate for OIDC logins (issue #997).
// No session or token may be issued until the account owner explicitly confirms
// the request by email. Tokens are single-use, stored only as SHA-256, and always
// expire. Confirmation requires an explicit POST decision; a plain GET on the
// emailed link only reveals the pending state.
const crypto = require('node:crypto');

const PROVIDERS = Object.freeze(['google', 'microsoft', 'apple', 'github', 'facebook', 'email']);
const ORIGINS = Object.freeze(['web', 'mobile']);
const TOKEN_BYTES = 32;
const DEFAULT_TTL_SECONDS = 900;
const MAX_TTL_SECONDS = 3600;
const STATUSES = Object.freeze(['pending', 'approved', 'rejected', 'expired', 'consumed']);

class ApprovalError extends Error {
  constructor(code, httpStatus = 400) {
    super(code);
    this.name = 'ApprovalError';
    this.code = code;
    this.httpStatus = httpStatus;
  }
}

const DDL_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS login_approval_requests (
     id TEXT PRIMARY KEY,
     provider TEXT NOT NULL,
     origin TEXT NOT NULL,
     email TEXT NOT NULL,
     email_norm TEXT NOT NULL,
     subject_hash TEXT NOT NULL,
     issuer_hash TEXT NOT NULL,
     token_hash TEXT NOT NULL UNIQUE,
     resume_token_hash TEXT,
     status TEXT NOT NULL,
     attempt_count INTEGER NOT NULL DEFAULT 0,
     created_at TEXT NOT NULL,
     expires_at TEXT NOT NULL,
     decided_at TEXT,
     decided_by TEXT,
     consumed_at TEXT,
     consumed_session_hash TEXT,
     reason TEXT
   )`,
  'CREATE UNIQUE INDEX IF NOT EXISTS uq_login_approval_resume_token ON login_approval_requests(resume_token_hash)',
  'CREATE INDEX IF NOT EXISTS idx_login_approval_status_exp ON login_approval_requests(status, expires_at)',
  'CREATE INDEX IF NOT EXISTS idx_login_approval_email ON login_approval_requests(email_norm, created_at)'
];

function ensureSchema(db) {
  // PostgreSQL production roles deliberately have no direct table privileges.
  // Migration 117/118 own schema creation and the SECURITY DEFINER API owns access.
  if (db && db.engine === 'postgres') return true;
  // Runtime roles are intentionally not granted DDL privileges. A production
  // migration creates this table/index; tests and local SQLite may bootstrap it.
  let tableExists = false;
  try { db.prepare('SELECT 1 FROM login_approval_requests LIMIT 0').all(); tableExists = true; }
  catch (_) { tableExists = false; }
  if (!tableExists) {
    if (String(process.env.NODE_ENV || '').toLowerCase() === 'production') throw new ApprovalError('APPROVAL_SCHEMA_MIGRATION_REQUIRED', 503);
    for (const statement of DDL_STATEMENTS) db.exec(statement);
    return true;
  }
  try {
    db.prepare('SELECT resume_token_hash FROM login_approval_requests LIMIT 0').all();
  } catch (_) {
    // Only legacy schemas reach this branch. The forward migration is required
    // in production; this additive fallback is for local/test compatibility.
    if (String(process.env.NODE_ENV || '').toLowerCase() === 'production') throw new ApprovalError('APPROVAL_SCHEMA_MIGRATION_REQUIRED', 503);
    db.exec('ALTER TABLE login_approval_requests ADD COLUMN resume_token_hash TEXT');
    db.exec('CREATE UNIQUE INDEX IF NOT EXISTS uq_login_approval_resume_token ON login_approval_requests(resume_token_hash)');
    db.exec("UPDATE login_approval_requests SET status='expired' WHERE resume_token_hash IS NULL AND status IN ('pending','approved')");
  }
  return true;
}

function sha256(value) {
  return crypto.createHash('sha256').update(String(value), 'utf8').digest('hex');
}
function nowIso(t = Date.now()) { return new Date(t).toISOString(); }
function newToken() { return crypto.randomBytes(TOKEN_BYTES).toString('base64url'); }
function normalizeEmail(value) { return String(value || '').trim().toLowerCase(); }

function requireAudit(audit) {
  if (typeof audit !== 'function') throw new ApprovalError('APPROVAL_AUDIT_SINK_REQUIRED', 500);
  return audit;
}

function emit(audit, event) {
  // Audit payloads never carry tokens, hashes of tokens beyond the request id, or
  // raw identity claims.
  try {
    audit(event);
  } catch (_) {
    // An audit sink failure must not silently allow a login; the caller records
    // the failure via the returned status instead of throwing past the gate.
    throw new ApprovalError('APPROVAL_AUDIT_WRITE_FAILED', 500);
  }
}

function validateIdentity(identity) {
  if (!identity || typeof identity !== 'object') throw new ApprovalError('OIDC_IDENTITY_INVALID', 401);
  const provider = String(identity.provider || '').toLowerCase();
  if (!PROVIDERS.includes(provider)) throw new ApprovalError('OIDC_PROVIDER_UNSUPPORTED', 400);
  const subject = String(identity.subject || '').trim();
  if (!subject) throw new ApprovalError('OIDC_SUBJECT_MISSING', 401);
  const issuer = String(identity.issuer || '').trim();
  if (!issuer) throw new ApprovalError('OIDC_CLAIM_ISS_INVALID', 401);
  const email = normalizeEmail(identity.email);
  if (!email) throw new ApprovalError('OIDC_VERIFIED_EMAIL_REQUIRED', 401);
  if (identity.emailVerified !== true) throw new ApprovalError('OIDC_VERIFIED_EMAIL_REQUIRED', 401);
  return {
    provider,
    subjectHash: sha256(`sub:${provider}:${subject}`),
    issuerHash: sha256(`iss:${provider}:${issuer}`),
    email,
    emailNorm: email
  };
}

function ttlOf(ttlSeconds) {
  const requested = Number(ttlSeconds);
  if (!Number.isFinite(requested) || requested <= 0) return DEFAULT_TTL_SECONDS;
  return Math.min(Math.floor(requested), MAX_TTL_SECONDS);
}

/**
 * Create a pending approval request. Returns the one-time plaintext token exactly
 * once; only its SHA-256 is persisted. No session is created here.
 */
function createRequest(options) {
  const { db, identity, origin, audit, ttlSeconds, reason } = options || {};
  if (!db) throw new ApprovalError('APPROVAL_DB_REQUIRED', 500);
  const sink = requireAudit(audit);
  if (!ORIGINS.includes(String(origin))) throw new ApprovalError('APPROVAL_ORIGIN_INVALID', 400);
  const claims = validateIdentity(identity);
  ensureSchema(db);

  const id = `lar_${crypto.randomBytes(16).toString('hex')}`;
  const token = newToken(); // owner-only decision bearer; never returned to the requester
  const resumeToken = newToken(); // requester-only continuation bearer
  const createdAt = nowIso();
  const expiresAt = nowIso(Date.now() + ttlOf(ttlSeconds) * 1000);

  if (db.engine === 'postgres') {
    const created = db.prepare('SELECT public.opscore_owner_approval_create(?,?,?,?,?,?,?,?,?,?,?,?,?,?) AS created').get(
      id, claims.provider, String(origin), claims.email, claims.emailNorm, claims.subjectHash,
      claims.issuerHash, sha256(token), sha256(resumeToken), 'pending', 0, createdAt, expiresAt,
      String(reason || '').slice(0, 200)
    );
    if (!created || created.created !== true) throw new ApprovalError('APPROVAL_PERSIST_FAILED', 500);
  } else {
    db.prepare(`INSERT INTO login_approval_requests
      (id,provider,origin,email,email_norm,subject_hash,issuer_hash,token_hash,status,attempt_count,created_at,expires_at,reason)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(
      id, claims.provider, String(origin), claims.email, claims.emailNorm, claims.subjectHash,
      claims.issuerHash, sha256(token), 'pending', 0, createdAt, expiresAt, String(reason || '').slice(0, 200)
    );
    const resumeWrite = db.prepare('UPDATE login_approval_requests SET resume_token_hash=? WHERE id=? AND resume_token_hash IS NULL').run(sha256(resumeToken), id);
    if (resumeWrite.changes !== 1) throw new ApprovalError('APPROVAL_RESUME_TOKEN_PERSIST_FAILED', 500);
  }

  emit(sink, {
    action: 'login_approval.requested',
    requestId: id,
    provider: claims.provider,
    origin: String(origin),
    emailSha256: sha256(claims.email),
    expiresAt
  });

  return Object.freeze({ id, ownerToken: token, resumeToken, expiresAt, status: 'pending', provider: claims.provider, origin: String(origin) });
}

function findByToken(db, token) {
  if (!db) throw new ApprovalError('APPROVAL_DB_REQUIRED', 500);
  const raw = String(token || '');
  if (raw.length < 32 || raw.length > 256) throw new ApprovalError('APPROVAL_TOKEN_INVALID', 400);
  ensureSchema(db);
  return db.engine === 'postgres'
    ? db.prepare("SELECT * FROM public.opscore_owner_approval_get(?, 'owner')").get(sha256(raw))
    : db.prepare('SELECT * FROM login_approval_requests WHERE token_hash=?').get(sha256(raw));
}

function findByResumeToken(db, token) {
  if (!db) throw new ApprovalError('APPROVAL_DB_REQUIRED', 500);
  const raw = String(token || '');
  if (raw.length < 32 || raw.length > 256) throw new ApprovalError('APPROVAL_RESUME_TOKEN_INVALID', 400);
  ensureSchema(db);
  return db.engine === 'postgres'
    ? db.prepare("SELECT * FROM public.opscore_owner_approval_get(?, 'resume')").get(sha256(raw))
    : db.prepare('SELECT * FROM login_approval_requests WHERE resume_token_hash=?').get(sha256(raw));
}

function markExpired(db, row) {
  if (row.status !== 'pending') return row;
  if (db.engine === 'postgres') {
    const result = db.prepare('SELECT public.opscore_owner_approval_expire(?,?) AS status').get(row.id, nowIso());
    return result && result.status ? { ...row, status: result.status } : row;
  }
  const changed = db.prepare(`UPDATE login_approval_requests SET status='expired'
    WHERE id=? AND status='pending'`).run(row.id).changes;
  if (!changed) return db.prepare('SELECT * FROM login_approval_requests WHERE id=?').get(row.id);
  return { ...row, status: 'expired' };
}

/** Read-only view used by the emailed GET link. Never mutates, never decides. */
function viewRequest(options) {
  const { db, token } = options || {};
  const row = findByToken(db, token);
  if (!row) throw new ApprovalError('APPROVAL_REQUEST_NOT_FOUND', 404);
  const effective = row.status === 'pending' && Date.parse(row.expires_at) <= Date.now()
    ? { ...row, status: 'expired' } : row;
  return Object.freeze({
    requestId: row.id,
    status: effective.status,
    provider: row.provider,
    origin: row.origin,
    email: row.email,
    createdAt: row.created_at,
    expiresAt: row.expires_at,
    decidedAt: row.decided_at || null,
    decidable: effective.status === 'pending'
  });
}

/** Explicit POST decision. Rejects a second decision with the recorded status. */
function decide(options) {
  const { db, token, decision, decidedBy, audit, reason } = options || {};
  const sink = requireAudit(audit);
  if (decision !== 'approve' && decision !== 'reject') throw new ApprovalError('APPROVAL_DECISION_INVALID', 400);
  let row = findByToken(db, token);
  if (!row) throw new ApprovalError('APPROVAL_REQUEST_NOT_FOUND', 404);
  if (row.status === 'pending' && Date.parse(row.expires_at) <= Date.now()) {
    row = markExpired(db, row);
  }
  if (row.status !== 'pending') {
    emit(sink, { action: 'login_approval.decision_rejected', requestId: row.id, status: row.status });
    throw new ApprovalError(`APPROVAL_${String(row.status).toUpperCase()}`, 409);
  }
  const nextStatus = decision === 'approve' ? 'approved' : 'rejected';
  const decidedAt = nowIso();
  const changed = db.engine === 'postgres'
    ? (db.prepare('SELECT public.opscore_owner_approval_decide(?,?,?,?,?) AS changed').get(
        sha256(String(token)), nextStatus, decidedAt, String(decidedBy || 'owner').slice(0, 200),
        String(reason || '').slice(0, 200)
      ) || {}).changed === true
    : db.prepare(`UPDATE login_approval_requests
        SET status=?, decided_at=?, decided_by=?, reason=?
        WHERE id=? AND status='pending' AND decided_at IS NULL`).run(
        nextStatus, decidedAt, String(decidedBy || 'owner').slice(0, 200), String(reason || '').slice(0, 200), row.id
      ).changes === 1;
  if (!changed) {
    emit(sink, { action: 'login_approval.decision_rejected', requestId: row.id, status: 'race' });
    throw new ApprovalError('APPROVAL_ALREADY_DECIDED', 409);
  }
  emit(sink, {
    action: decision === 'approve' ? 'login_approval.approved' : 'login_approval.rejected',
    requestId: row.id,
    provider: row.provider,
    origin: row.origin,
    emailSha256: sha256(row.email_norm),
    decidedBy: String(decidedBy || 'owner').slice(0, 200)
  });
  return Object.freeze({ requestId: row.id, status: nextStatus });
}

/**
 * Consume an approved request exactly once and only for the same identity that
 * created it. Returns the session payload from issueSession(); nothing is issued
 * unless the atomic consume update succeeds.
 */
function consume(options) {
  const { db, token, identity, issueSession, audit } = options || {};
  const sink = requireAudit(audit);
  if (typeof issueSession !== 'function') throw new ApprovalError('APPROVAL_SESSION_FACTORY_REQUIRED', 500);
  const claims = validateIdentity(identity);
  let row = findByResumeToken(db, token);
  if (!row) throw new ApprovalError('APPROVAL_REQUEST_NOT_FOUND', 404);
  if (row.status === 'pending' && Date.parse(row.expires_at) <= Date.now()) row = markExpired(db, row);

  if (row.status === 'pending') throw new ApprovalError('APPROVAL_PENDING_OWNER_DECISION', 403);
  if (row.status === 'rejected') throw new ApprovalError('APPROVAL_REJECTED', 403);
  if (row.status === 'expired') throw new ApprovalError('APPROVAL_REQUEST_EXPIRED', 410);
  if (row.status === 'consumed') throw new ApprovalError('APPROVAL_TOKEN_ALREADY_USED', 409);
  if (row.status !== 'approved') throw new ApprovalError('APPROVAL_STATE_INVALID', 409);

  if (row.subject_hash !== claims.subjectHash || row.issuer_hash !== claims.issuerHash
      || row.email_norm !== claims.emailNorm) {
    emit(sink, { action: 'login_approval.identity_mismatch', requestId: row.id, provider: claims.provider });
    throw new ApprovalError('APPROVAL_IDENTITY_MISMATCH', 409);
  }

  const consumedAt = nowIso();
  const changed = db.engine === 'postgres'
    ? (db.prepare('SELECT public.opscore_owner_approval_consume(?,?,?,?,?) AS changed').get(
        row.id, claims.subjectHash, claims.issuerHash, claims.emailNorm, consumedAt
      ) || {}).changed === true
    : db.prepare(`UPDATE login_approval_requests
        SET status='consumed', consumed_at=?
        WHERE id=? AND status='approved' AND consumed_at IS NULL`).run(consumedAt, row.id).changes === 1;
  if (!changed) {
    emit(sink, { action: 'login_approval.replay_blocked', requestId: row.id });
    throw new ApprovalError('APPROVAL_TOKEN_ALREADY_USED', 409);
  }

  // Keep the approval exclusive while issuing a session. If issuance or
  // persistence of its fingerprint fails, restore the approval for a safe retry.
  // Any session row created before a downstream failure is unreachable because
  // its random bearer token is never returned to the caller.
  const restoreApproval = () => {
    const restored = db.engine === 'postgres'
      ? (db.prepare('SELECT public.opscore_owner_approval_restore(?) AS restored').get(row.id) || {}).restored === true
      : db.prepare(`UPDATE login_approval_requests
          SET status='approved', consumed_at=NULL, consumed_session_hash=NULL
          WHERE id=? AND status='consumed' AND consumed_at IS NOT NULL`).run(row.id).changes === 1;
    if (!restored) throw new ApprovalError('APPROVAL_RECOVERY_FAILED', 500);
  };
  let session;
  try {
    session = issueSession({ requestId: row.id, provider: claims.provider, email: claims.email });
    if (!session || typeof session.token !== 'string' || !session.token) throw new Error('EMPTY_SESSION');
    const fingerprintWrite = db.engine === 'postgres'
      ? (db.prepare('SELECT public.opscore_owner_approval_fingerprint(?,?) AS written').get(row.id, sha256(session.token)) || {}).written === true
      : db.prepare("UPDATE login_approval_requests SET consumed_session_hash=? WHERE id=? AND status='consumed'")
          .run(sha256(session.token), row.id).changes === 1;
    if (!fingerprintWrite) throw new Error('APPROVAL_SESSION_FINGERPRINT_WRITE_FAILED');
  } catch (error) {
    restoreApproval();
    emit(sink, { action: 'login_approval.session_issue_failed', requestId: row.id, code: error && error.message });
    throw new ApprovalError('APPROVAL_SESSION_ISSUE_FAILED', 500);
  }
  emit(sink, {
    action: 'login_approval.consumed',
    requestId: row.id,
    provider: claims.provider,
    origin: row.origin,
    emailSha256: sha256(claims.email)
  });
  return Object.freeze({ requestId: row.id, session });
}

function expireSweep(db, at = Date.now()) {
  ensureSchema(db);
  return db.engine === 'postgres'
    ? (db.prepare('SELECT public.opscore_owner_approval_expire_sweep(?) AS expired').get(nowIso(at)) || {}).expired
    : db.prepare(`UPDATE login_approval_requests SET status='expired'
        WHERE status='pending' AND expires_at <= ?`).run(nowIso(at)).changes;
}

/** Resend transport. Injectable fetch so delivery can be tested without live mail. */
async function sendApprovalEmail(options) {
  const {
    to, token, requestId, provider, origin, apiKey, from, baseUrl,
    fetchImpl = globalThis.fetch, timeoutMs = 10000
  } = options || {};
  if (!apiKey || !from) throw new ApprovalError('EMAIL_PROVIDER_NOT_CONFIGURED', 503);
  if (typeof fetchImpl !== 'function') throw new ApprovalError('EMAIL_TRANSPORT_UNAVAILABLE', 503);
  const link = `${String(baseUrl).replace(/\/$/, '')}/api/v1/auth/owner-approval#token=${encodeURIComponent(token)}`;
  const body = {
    from,
    to: [to],
    subject: `OpsCore sign-in approval required (${provider} / ${origin})`,
    text: [
      'A sign-in attempt requires your approval.',
      '',
      `Provider: ${provider}`,
      `Client: ${origin}`,
      `Request: ${requestId}`,
      `Expires: in 15 minutes`,
      '',
      'Open the link to review, then press Approve or Reject. Opening the link alone does nothing:',
      link,
      '',
      'If this was not you, reject the request and change your password.'
    ].join('\n')
  };
  const controller = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  let response;
  try {
    response = await fetchImpl('https://api.resend.com/emails', {
      method: 'POST',
      headers: { authorization: `Bearer ${apiKey}`, 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller ? controller.signal : undefined
    });
  } catch (error) {
    throw new ApprovalError('EMAIL_TRANSPORT_FAILED', 502);
  } finally {
    if (timer) clearTimeout(timer);
  }
  if (!response || !response.ok) throw new ApprovalError('EMAIL_TRANSPORT_REJECTED', 502);
  let payload = {};
  try { payload = await response.json(); } catch (_) { payload = {}; }
  return Object.freeze({ ok: true, providerMessageId: String(payload.id || '').slice(0, 180) });
}

module.exports = {
  PROVIDERS,
  ORIGINS,
  STATUSES,
  DEFAULT_TTL_SECONDS,
  MAX_TTL_SECONDS,
  ApprovalError,
  ensureSchema,
  createRequest,
  viewRequest,
  decide,
  consume,
  expireSweep,
  sendApprovalEmail,
  sha256
};
