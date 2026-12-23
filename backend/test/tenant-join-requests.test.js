'use strict';
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { DatabaseSync } = require('node:sqlite');
const join = require('../src/tenant-join-requests');
function fixture() {
  const db = new DatabaseSync(':memory:'); db.engine = 'sqlite';
  db.exec("CREATE TABLE organizations(id TEXT PRIMARY KEY,name TEXT NOT NULL,created_at TEXT NOT NULL);" +
    "CREATE TABLE users(id TEXT PRIMARY KEY,email TEXT NOT NULL UNIQUE,password_hash TEXT NOT NULL,status TEXT NOT NULL,created_at TEXT NOT NULL);" +
    "CREATE TABLE memberships(user_id TEXT NOT NULL,organization_id TEXT NOT NULL,role TEXT NOT NULL,created_at TEXT NOT NULL,PRIMARY KEY(user_id,organization_id));" +
    "CREATE TABLE oidc_identities(id TEXT PRIMARY KEY,issuer TEXT NOT NULL,subject TEXT NOT NULL,user_id TEXT NOT NULL,email_at_link TEXT NOT NULL,created_at TEXT NOT NULL,updated_at TEXT NOT NULL,UNIQUE(issuer,subject));" +
    "INSERT INTO organizations VALUES('org-alpha','Alpha','2026-01-01T00:00:00.000Z');" +
    "INSERT INTO organizations VALUES('org-beta','Beta','2026-01-01T00:00:00.000Z');" +
    "INSERT INTO users VALUES('admin-alpha','admin@alpha.example','unused','active','2026-01-01T00:00:00.000Z');" +
    "INSERT INTO users VALUES('admin-beta','admin@beta.example','unused','active','2026-01-01T00:00:00.000Z');" +
    "INSERT INTO memberships VALUES('admin-alpha','org-alpha','admin','2026-01-01T00:00:00.000Z');" +
    "INSERT INTO memberships VALUES('admin-beta','org-beta','owner','2026-01-01T00:00:00.000Z');");
  return db;
}
const identity = { provider: 'email', email: 'new.user@example.com', emailVerified: true, issuer: 'https://identity.example/', subject: 'subject-new-user' };
test('tenant signup remains unprovisioned until the selected organization approves', () => {
  const db=fixture(); try {
    const request=join.createRequest({db,organizationId:'org-alpha',identity});
    assert.deepEqual(join.listApproverEmails(db,'org-alpha'),['admin@alpha.example']);
    assert.equal(db.prepare('SELECT count(*) AS n FROM users WHERE email=?').get(identity.email).n,0);
    assert.equal(join.viewRequest({db,token:request.adminToken}).status,'pending');
    assert.throws(()=>join.provision({db,token:request.resumeToken,identity}),{code:'TENANT_JOIN_APPROVAL_PENDING'});
    join.decide({db,token:request.adminToken,decision:'approve'});
    const provisioned=join.provision({db,token:request.resumeToken,identity});
    assert.equal(provisioned.organization_id,'org-alpha'); assert.equal(provisioned.role,'member');
    const user=db.prepare('SELECT id,email,status FROM users WHERE email=?').get(identity.email);
    assert.equal(user.status,'active');
    assert.equal(db.prepare('SELECT role FROM memberships WHERE user_id=? AND organization_id=?').get(user.id,'org-alpha').role,'member');
    assert.equal(db.prepare('SELECT count(*) AS n FROM oidc_identities WHERE user_id=?').get(user.id).n,1);
    assert.equal(db.prepare('SELECT status FROM organization_join_requests WHERE id=?').get(request.id).status,'consumed');
  } finally { db.close(); }
});
test('duplicate active organization requests are rejected without creating a second token', () => {
  const db=fixture(); try {
    join.createRequest({db,organizationId:'org-alpha',identity});
    assert.throws(()=>join.createRequest({db,organizationId:'org-alpha',identity}),{code:'TENANT_JOIN_REQUEST_ALREADY_EXISTS'});
    assert.equal(db.prepare("SELECT count(*) AS n FROM organization_join_requests WHERE organization_id='org-alpha' AND email_norm=?").get(identity.email).n,1);
  } finally { db.close(); }
});

test('expired active request does not block a fresh organization signup request', () => {
  const db=fixture(); try {
    const first=join.createRequest({db,organizationId:'org-alpha',identity});
    db.prepare("UPDATE organization_join_requests SET expires_at='2000-01-01T00:00:00.000Z' WHERE id=?").run(first.id);
    const second=join.createRequest({db,organizationId:'org-alpha',identity});
    assert.notEqual(first.id,second.id);
    assert.equal(db.prepare("SELECT status FROM organization_join_requests WHERE id=?").get(first.id).status,'expired');
    assert.equal(db.prepare("SELECT status FROM organization_join_requests WHERE id=?").get(second.id).status,'pending');
  } finally { db.close(); }
});

test('failed owner notification expires the pending request instead of leaving it active', () => {
  const db=fixture(); try {
    const request=join.createRequest({db,organizationId:'org-alpha',identity});
    assert.equal(join.expireRequest({db,requestId:request.id}),true);
    assert.equal(db.prepare('SELECT status FROM organization_join_requests WHERE id=?').get(request.id).status,'expired');
    assert.equal(join.expireRequest({db,requestId:request.id}),false);
  } finally { db.close(); }
});

test('rejected tenant request never creates an account or membership', () => {
  const db=fixture(); try {
    const request=join.createRequest({db,organizationId:'org-alpha',identity});
    join.decide({db,token:request.adminToken,decision:'reject'});
    assert.throws(()=>join.provision({db,token:request.resumeToken,identity}),{code:'TENANT_JOIN_APPROVAL_REJECTED'});
    assert.equal(db.prepare('SELECT count(*) AS n FROM users WHERE email=?').get(identity.email).n,0);
  } finally { db.close(); }
});
test('organization code is tenant-bound and never falls back to another organization', () => {
  const db=fixture(); try {
    assert.throws(()=>join.createRequest({db,organizationId:'org-missing',identity}),{code:'ORGANIZATION_CODE_INVALID'});
    const request=join.createRequest({db,organizationId:'org-beta',identity});
    assert.deepEqual(join.listApproverEmails(db,'org-beta'),['admin@beta.example']);
    assert.equal(join.viewRequest({db,token:request.adminToken}).organizationId,'org-beta');
  } finally { db.close(); }
});
test('verified email cannot implicitly link a pre-existing OpsCore account', () => {
  const db=fixture(); try {
    const request=join.createRequest({db,organizationId:'org-alpha',identity});
    join.decide({db,token:request.adminToken,decision:'approve'});
    db.prepare("INSERT INTO users VALUES('preexisting','new.user@example.com','existing-hash','active','2026-01-01T00:00:00.000Z')").run();
    assert.throws(()=>join.provision({db,token:request.resumeToken,identity}),{code:'OIDC_USER_NOT_PROVISIONED'});
    assert.equal(db.prepare("SELECT count(*) AS n FROM oidc_identities WHERE user_id='preexisting'").get().n,0);
    assert.equal(db.prepare("SELECT count(*) AS n FROM memberships WHERE user_id='preexisting' AND organization_id='org-alpha'").get().n,0);
  } finally { db.close(); }
});

test('signup requires verified identity and a bounded organization identifier', () => {
  const db=fixture(); try {
    assert.throws(()=>join.createRequest({db,organizationId:'org-alpha',identity:{...identity,emailVerified:false}}),{code:'OIDC_VERIFIED_EMAIL_REQUIRED'});
    assert.throws(()=>join.createRequest({db,organizationId:'',identity}),{code:'ORGANIZATION_CODE_REQUIRED'});
  } finally { db.close(); }
});
test('PostgreSQL tenant signup migration uses the definer boundary and native timestamp casts', () => {
  const migration = fs.readFileSync(path.join(__dirname, '../sql/postgres/126_tenant_self_signup_approval.sql'), 'utf8');
  assert.match(migration, /GRANT USAGE ON SCHEMA opscore_security TO opscore_runtime, opscore_app/);
  assert.match(migration, /n\.nspname='opscore_security'/);
  assert.doesNotMatch(migration, /GRANT USAGE, CREATE ON SCHEMA public/);
  assert.doesNotMatch(migration, /REVOKE CREATE ON SCHEMA public/);
  assert.match(migration, /ALTER TABLE public\.organization_join_requests ENABLE ROW LEVEL SECURITY/);
  assert.match(migration, /ALTER TABLE public\.organization_join_requests FORCE ROW LEVEL SECURITY/);
  assert.match(migration, /USING \(false\) WITH CHECK \(false\)/);
  assert.match(migration, /p_now::timestamptz/);
  assert.match(migration, /'member',p_now::timestamptz/);
  assert.match(migration, /ALTER FUNCTION %s OWNER TO opscore_auth_definer/);
  assert.match(migration, /opscore_tenant_join_request_expire/);
});
