'use strict';
const crypto = require('node:crypto');
const { id, randomToken, hashPassword } = require('./security');

const PROVIDERS = new Set(['google','microsoft','apple','github','email']);
const TTL_MS = 24 * 60 * 60 * 1000;
class TenantJoinError extends Error {
  constructor(code, status = 400) { super(code); this.code = code; this.status = status; }
}
function sha256(value) {
  return crypto.createHash('sha256').update(String(value), 'utf8').digest('hex');
}
function normalizeIdentity(identity) {
  if (!identity || identity.emailVerified !== true) throw new TenantJoinError('OIDC_VERIFIED_EMAIL_REQUIRED', 401);
  const provider = String(identity.provider || '').toLowerCase();
  const email = String(identity.email || '').trim().toLowerCase();
  const issuer = String(identity.issuer || '').trim().replace(/\/$/, '');
  const subject = String(identity.subject || '').trim();
  if (!PROVIDERS.has(provider) || !email || email.length > 320 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)
      || !issuer || issuer.length > 2048 || !subject || subject.length > 1024) {
    throw new TenantJoinError('TENANT_JOIN_IDENTITY_INVALID', 401);
  }
  return { provider, email, issuer, subject, emailNorm: email,
    subjectHash: sha256('sub:' + provider + ':' + subject),
    issuerHash: sha256('iss:' + provider + ':' + issuer) };
}
function ensureSqlite(db) {
  if (db.engine === 'postgres') return;
  db.exec(`CREATE TABLE IF NOT EXISTS organization_join_requests (
    id TEXT PRIMARY KEY, organization_id TEXT NOT NULL, provider TEXT NOT NULL,
    email TEXT NOT NULL, email_norm TEXT NOT NULL, subject_hash TEXT NOT NULL,
    issuer_hash TEXT NOT NULL, admin_token_hash TEXT NOT NULL UNIQUE,
    resume_token_hash TEXT NOT NULL UNIQUE, status TEXT NOT NULL,
    created_at TEXT NOT NULL, expires_at TEXT NOT NULL, decided_at TEXT,
    decided_by TEXT, consumed_at TEXT, reason TEXT NOT NULL DEFAULT ''
  )`);
  db.exec('CREATE INDEX IF NOT EXISTS idx_org_join_requests_tenant_status ON organization_join_requests(organization_id,status,created_at)');
  db.exec("CREATE UNIQUE INDEX IF NOT EXISTS idx_org_join_requests_active_identity ON organization_join_requests(organization_id,email_norm) WHERE status IN ('pending','approved')");
}
function createRequest({ db, organizationId, identity }) {
  if (!db) throw new TenantJoinError('DATABASE_REQUIRED', 500);
  const orgId = String(organizationId || '').trim();
  if (!orgId || orgId.length > 128) throw new TenantJoinError('ORGANIZATION_CODE_REQUIRED', 422);
  const claims = normalizeIdentity(identity);
  ensureSqlite(db);
  const requestId = id('ojr'), adminToken = randomToken(), resumeToken = randomToken();
  const createdAt = new Date().toISOString(), expiresAt = new Date(Date.now() + TTL_MS).toISOString();
  if (db.engine === 'postgres') {
    const result = db.prepare('SELECT opscore_security.opscore_tenant_join_request_create(?,?,?,?,?,?,?,?,?,?,?) AS created').get(
      requestId, orgId, claims.provider, claims.email, claims.emailNorm,
      claims.subjectHash, claims.issuerHash, sha256(adminToken), sha256(resumeToken), createdAt, expiresAt
    );
    if (!result || result.created !== true) throw new TenantJoinError('TENANT_JOIN_REQUEST_CREATE_FAILED', 503);
  } else {
    const org = db.prepare('SELECT id FROM organizations WHERE id=?').get(orgId);
    if (!org) throw new TenantJoinError('ORGANIZATION_CODE_INVALID', 404);
    const admins = db.prepare(`SELECT 1 FROM memberships m JOIN users u ON u.id=m.user_id
      WHERE m.organization_id=? AND m.role IN ('owner','admin') AND u.status='active' LIMIT 1`).get(orgId);
    if (!admins) throw new TenantJoinError('ORGANIZATION_APPROVER_NOT_CONFIGURED', 503);
    db.prepare(`UPDATE organization_join_requests SET status='expired'
      WHERE organization_id=? AND email_norm=? AND status IN ('pending','approved') AND expires_at<=?`).run(orgId,claims.emailNorm,createdAt);
    try {
      db.prepare(`INSERT INTO organization_join_requests
        (id,organization_id,provider,email,email_norm,subject_hash,issuer_hash,admin_token_hash,resume_token_hash,status,created_at,expires_at)
        VALUES(?,?,?,?,?,?,?,?,?,'pending',?,?)`).run(requestId,orgId,claims.provider,claims.email,claims.emailNorm,
        claims.subjectHash,claims.issuerHash,sha256(adminToken),sha256(resumeToken),createdAt,expiresAt);
    } catch (error) {
      if (String(error?.message || '').includes('UNIQUE constraint failed') || Number(error?.errcode) === 2067) throw new TenantJoinError('TENANT_JOIN_REQUEST_ALREADY_EXISTS', 409);
      throw error;
    }
  }
  return Object.freeze({ id: requestId, adminToken, resumeToken, expiresAt, email: claims.email, provider: claims.provider, organizationId: orgId });
}
function expireRequest({ db, requestId }) {
  if (!db || !requestId) throw new TenantJoinError('TENANT_JOIN_REQUEST_NOT_FOUND', 404);
  const now = new Date().toISOString();
  if (db.engine === 'postgres') {
    const result = db.prepare('SELECT opscore_security.opscore_tenant_join_request_expire(?,?) AS expired').get(String(requestId), now);
    return Boolean(result && result.expired);
  }
  return db.prepare("UPDATE organization_join_requests SET status='expired' WHERE id=? AND status='pending'").run(String(requestId)).changes === 1;
}
function listApproverEmails(db, organizationId) {
  const orgId = String(organizationId || '').trim();
  if (db.engine === 'postgres') return db.prepare('SELECT email FROM opscore_security.opscore_tenant_join_request_admins(?)').all(orgId).map(x => x.email);
  if (!db.prepare('SELECT 1 FROM organizations WHERE id=?').get(orgId)) throw new TenantJoinError('ORGANIZATION_CODE_INVALID', 404);
  return db.prepare(`SELECT DISTINCT lower(u.email) AS email FROM memberships m
    JOIN users u ON u.id=m.user_id WHERE m.organization_id=? AND m.role IN ('owner','admin')
    AND u.status='active' ORDER BY lower(u.email)`).all(orgId).map(x => x.email);
}
function findByToken(db, token, kind) {
  const raw = String(token || '');
  if (raw.length < 32 || raw.length > 256) throw new TenantJoinError('TENANT_JOIN_TOKEN_INVALID', 400);
  const digest = sha256(raw);
  if (db.engine === 'postgres') {
    return db.prepare('SELECT * FROM opscore_security.opscore_tenant_join_request_get(?,?)').get(digest,kind) || null;
  }
  return db.prepare('SELECT * FROM organization_join_requests WHERE ' + (kind === 'admin' ? 'admin_token_hash' : 'resume_token_hash') + '=?').get(digest) || null;
}
function viewRequest({ db, token }) {
  const row = findByToken(db, token, 'admin');
  if (!row) throw new TenantJoinError('TENANT_JOIN_REQUEST_NOT_FOUND', 404);
  const status = row.status === 'pending' && Date.parse(row.expires_at) <= Date.now() ? 'expired' : row.status;
  return Object.freeze({ requestId: row.id, organizationId: row.organization_id,
    email: row.email, provider: row.provider, status, expiresAt: row.expires_at,
    decidable: status === 'pending' });
}
function decide({ db, token, decision, decidedBy = 'organization-admin-email' }) {
  const status = decision === 'approve' ? 'approved' : decision === 'reject' ? 'rejected' : '';
  if (!status) throw new TenantJoinError('TENANT_JOIN_DECISION_INVALID', 422);
  const existing = findByToken(db, token, 'admin');
  if (!existing) throw new TenantJoinError('TENANT_JOIN_REQUEST_NOT_FOUND', 404);
  const now = new Date().toISOString();
  const changed = db.engine === 'postgres'
    ? db.prepare('SELECT opscore_security.opscore_tenant_join_request_decide(?,?,?,?,?) AS changed').get(sha256(token),status,now,decidedBy,'').changed
    : db.prepare(`UPDATE organization_join_requests SET status=?,decided_at=?,decided_by=?
        WHERE admin_token_hash=? AND status='pending' AND expires_at>?`).run(status,now,String(decidedBy).slice(0,200),sha256(token),now).changes === 1;
  if (!changed) throw new TenantJoinError('TENANT_JOIN_REQUEST_NOT_PENDING', 409);
  return { requestId: existing.id, status, decidedAt: now };
}
function provision({ db, token, identity }) {
  const claims = normalizeIdentity(identity);
  const row = findByToken(db, token, 'resume');
  if (!row) throw new TenantJoinError('TENANT_JOIN_REQUEST_NOT_FOUND', 404);
  if (row.status === 'pending') throw new TenantJoinError('TENANT_JOIN_APPROVAL_PENDING', 409);
  if (row.status === 'rejected') throw new TenantJoinError('TENANT_JOIN_APPROVAL_REJECTED', 403);
  if (row.status === 'expired' || Date.parse(row.expires_at) <= Date.now()) throw new TenantJoinError('TENANT_JOIN_REQUEST_EXPIRED', 410);
  if (row.status !== 'approved') throw new TenantJoinError('TENANT_JOIN_REQUEST_NOT_PENDING', 409);
  if (row.email_norm !== claims.emailNorm || row.subject_hash !== claims.subjectHash || row.issuer_hash !== claims.issuerHash) {
    throw new TenantJoinError('TENANT_JOIN_IDENTITY_MISMATCH', 403);
  }
  const now = new Date().toISOString(), userId = id('usr'), oidcId = id('oidc');
  const passwordHash = hashPassword(randomToken());
  let user;
  if (db.engine === 'postgres') {
    user = db.prepare('SELECT user_id,organization_id,role FROM opscore_security.opscore_tenant_join_request_provision(?,?,?,?,?,?,?,?,?,?)').get(
      row.id,claims.issuer,claims.subject,claims.email,userId,passwordHash,oidcId,claims.subjectHash,claims.issuerHash,now
    );
    if (!user) throw new TenantJoinError('TENANT_JOIN_PROVISION_FAILED', 503);
  } else {
    db.exec('BEGIN IMMEDIATE');
    try {
      const current = db.prepare(`SELECT * FROM organization_join_requests WHERE id=? AND status='approved'
        AND consumed_at IS NULL AND expires_at>?`).get(row.id,now);
      if (!current) throw new TenantJoinError('TENANT_JOIN_REQUEST_NOT_PENDING', 409);
      const linked = db.prepare('SELECT i.user_id,u.email,u.status FROM oidc_identities i JOIN users u ON u.id=i.user_id WHERE i.issuer=? AND i.subject=?').get(claims.issuer,claims.subject);
      let target;
      if (linked) {
        if (linked.status !== 'active' || linked.email.toLowerCase() !== claims.emailNorm) throw new TenantJoinError('OIDC_IDENTITY_ALREADY_LINKED', 409);
        target = linked.user_id;
      } else {
        const existing = db.prepare('SELECT id,status FROM users WHERE lower(email)=?').get(claims.emailNorm);
        // A verified email alone must never bypass the explicit OIDC account-link policy.
        if (existing) throw new TenantJoinError('OIDC_USER_NOT_PROVISIONED', 403);
        db.prepare('INSERT INTO users(id,email,password_hash,status,created_at) VALUES(?,?,?,\'active\',?)').run(userId,claims.emailNorm,passwordHash,now);
        target = userId;
        db.prepare('INSERT INTO oidc_identities(id,issuer,subject,user_id,email_at_link,created_at,updated_at) VALUES(?,?,?,?,?,?,?)').run(
          oidcId,claims.issuer,claims.subject,target,claims.emailNorm,now,now);
      }
      db.prepare(`INSERT OR IGNORE INTO memberships(user_id,organization_id,role,created_at) VALUES(?,?, 'member',?)`).run(target,current.organization_id,now);
      db.prepare(`UPDATE organization_join_requests SET status='consumed',consumed_at=? WHERE id=? AND organization_id=? AND status='approved' AND consumed_at IS NULL`).run(now,row.id,current.organization_id);
      user = { user_id: target, organization_id: current.organization_id, role: 'member' };
      db.exec('COMMIT');
    } catch (error) {
      try { db.exec('ROLLBACK'); }
      catch (rollbackError) { throw new AggregateError([error, rollbackError], 'Tenant join provisioning and rollback both failed'); }
      throw error;
    }
  }
  return user;
}
module.exports = { TenantJoinError, createRequest, expireRequest, listApproverEmails, viewRequest, decide, provision, ensureSqlite };
