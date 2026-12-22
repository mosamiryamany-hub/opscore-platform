'use strict';
// Issue #997 — owner email approval gate before any OIDC session issuance.
// Behavioral: real sqlite schema via openDb()/ensureSchema(), real crypto, injected transport.
const test = require('node:test');
const assert = require('node:assert/strict');
let openDb;
let appr;
try {
  ({ openDb } = require('../src/db'));
  appr = require('../src/owner-approval-login');
} catch (error) {
  const detail = `${error && error.name || 'Error'}: ${error && error.message || String(error)}`;
  process.stderr.write(`OWNER_APPROVAL_TEST_BOOTSTRAP_ERROR: ${detail}\n`);
  throw new Error(`OWNER_APPROVAL_TEST_BOOTSTRAP_FAILED: ${detail}`);
}

function fixture() {
  const db = openDb(':memory:');
  appr.ensureSchema(db);
  const events = [];
  return { db, events, audit: (e) => events.push(e) };
}
const ident = (over = {}) => ({
  provider: 'google', subject: 'sub-abc', issuer: 'https://accounts.google.com',
  email: 'owner@example.test', emailVerified: true, ...over
});
function sha256ForTest(value) { return require('node:crypto').createHash('sha256').update(value).digest('hex'); }
function makeSessionFactory(counter) {
  return () => { counter.n += 1; return { token: 'st_' + 'x'.repeat(40), user: 'u1' }; };
}

test('legacy approval rows without a requester continuation are expired during schema upgrade', () => {
  const db = openDb(':memory:');
  db.exec('CREATE TABLE login_approval_requests (id TEXT PRIMARY KEY, status TEXT NOT NULL)');
  db.prepare('INSERT INTO login_approval_requests(id,status) VALUES(?,?)').run('legacy-pending', 'pending');
  db.prepare('INSERT INTO login_approval_requests(id,status) VALUES(?,?)').run('legacy-approved', 'approved');
  db.prepare('INSERT INTO login_approval_requests(id,status) VALUES(?,?)').run('legacy-rejected', 'rejected');
  appr.ensureSchema(db);
  assert.equal(db.prepare('SELECT status FROM login_approval_requests WHERE id=?').get('legacy-pending').status, 'expired');
  assert.equal(db.prepare('SELECT status FROM login_approval_requests WHERE id=?').get('legacy-approved').status, 'expired');
  assert.equal(db.prepare('SELECT status FROM login_approval_requests WHERE id=?').get('legacy-rejected').status, 'rejected');
  db.close();
});

test('all supported web identity providers are accepted; unknown provider rejected', () => {
  for (const provider of ['google', 'microsoft', 'apple', 'github', 'facebook', 'email']) {
    const { db, audit } = fixture();
    const r = appr.createRequest({ db, identity: ident({ provider }), origin: 'web', audit });
    assert.equal(r.status, 'pending');
    assert.equal(r.provider, provider);
    assert.ok(r.ownerToken.length >= 43, 'owner decision token has >=256 bits of entropy (base64url)');
    assert.ok(r.resumeToken.length >= 43, 'requester continuation token has >=256 bits of entropy (base64url)');
  }
  const { db, audit } = fixture();
  assert.throws(() => appr.createRequest({ db, identity: ident({ provider: 'okta' }), origin: 'web', audit }),
    (e) => e.code === 'OIDC_PROVIDER_UNSUPPORTED');
});

test('token is stored only as SHA-256 and never returned by any read path', () => {
  const { db, audit, events } = fixture();
  const { ownerToken: token, resumeToken, id } = appr.createRequest({ db, identity: ident(), origin: 'web', audit });
  const row = db.prepare('SELECT token_hash,resume_token_hash FROM login_approval_requests WHERE id=?').get(id);
  assert.match(row.token_hash, /^[0-9a-f]{64}$/);
  assert.notEqual(row.token_hash, token);
  assert.match(row.resume_token_hash, /^[0-9a-f]{64}$/);
  assert.equal(row.resume_token_hash, sha256ForTest(resumeToken));
  assert.notEqual(row.token_hash, row.resume_token_hash);
  assert.notEqual(token, resumeToken);
  const view = appr.viewRequest({ db, token });
  assert.equal(view.requestId, id);
  assert.equal(JSON.stringify(view).includes(token), false, 'view never echoes the token');
  assert.equal(JSON.stringify(events).includes(token), false, 'audit log never carries the token');
  assert.equal(JSON.stringify(view).includes('sub-abc'), false, 'no raw OIDC subject in output');
});

test('GET-equivalent view is read-only: it cannot approve and does not mutate state', () => {
  const { db, audit } = fixture();
  const { ownerToken: token, resumeToken, id } = appr.createRequest({ db, identity: ident(), origin: 'web', audit });
  const v1 = appr.viewRequest({ db, token });
  assert.equal(v1.status, 'pending');
  assert.equal(v1.decidable, true);
  const v2 = appr.viewRequest({ db, token });
  assert.equal(v2.status, 'pending');
  const row = db.prepare('SELECT status,decided_at FROM login_approval_requests WHERE id=?').get(id);
  assert.equal(row.status, 'pending');
  assert.equal(row.decided_at, null);
});

test('no session is issued before owner approval', () => {
  const { db, audit } = fixture();
  const counter = { n: 0 };
  const { ownerToken: token, resumeToken } = appr.createRequest({ db, identity: ident(), origin: 'mobile', audit });
  assert.throws(
    () => appr.consume({ db, token: resumeToken, identity: ident(), issueSession: makeSessionFactory(counter), audit }),
    (e) => e.code === 'APPROVAL_PENDING_OWNER_DECISION' && e.httpStatus === 403
  );
  appr.viewRequest({ db, token });
  assert.equal(counter.n, 0, 'session factory never invoked before approval');
});

test('approved request issues exactly one session, then the token is dead', () => {
  const { db, audit } = fixture();
  const counter = { n: 0 };
  const { ownerToken: token, resumeToken } = appr.createRequest({ db, identity: ident(), origin: 'web', audit });
  appr.decide({ db, token, decision: 'approve', decidedBy: 'owner', audit });
  const out = appr.consume({ db, token: resumeToken, identity: ident(), issueSession: makeSessionFactory(counter), audit });
  assert.equal(out.session.token.startsWith('st_'), true);
  assert.equal(counter.n, 1);
  assert.throws(
    () => appr.consume({ db, token: resumeToken, identity: ident(), issueSession: makeSessionFactory(counter), audit }),
    (e) => e.code === 'APPROVAL_TOKEN_ALREADY_USED'
  );
  assert.equal(counter.n, 1, 'replay issues no second session');
});

test('owner approval preserves the existing issuer role and never elevates authorization', () => {
  const { db, audit } = fixture();
  const { ownerToken, resumeToken } = appr.createRequest({ db, identity: ident(), origin: 'web', audit });
  appr.decide({ db, token: ownerToken, decision: 'approve', decidedBy: 'owner', audit });
  const issued = appr.consume({
    db, token: resumeToken, identity: ident(),
    issueSession: () => ({ token: 'st_' + 'v'.repeat(40), role: 'viewer', permissions: ['read'] }),
    audit
  });
  assert.equal(issued.session.role, 'viewer');
  assert.deepEqual(issued.session.permissions, ['read']);
});

test('rejected request can never be consumed', () => {
  const { db, audit } = fixture();
  const counter = { n: 0 };
  const { ownerToken: token, resumeToken } = appr.createRequest({ db, identity: ident(), origin: 'web', audit });
  appr.decide({ db, token, decision: 'reject', decidedBy: 'owner', audit });
  assert.throws(() => appr.consume({ db, token: resumeToken, identity: ident(), issueSession: makeSessionFactory(counter), audit }),
    (e) => e.code === 'APPROVAL_REJECTED');
  assert.throws(() => appr.decide({ db, token, decision: 'approve', decidedBy: 'owner', audit }),
    (e) => e.code === 'APPROVAL_REJECTED');
  assert.equal(counter.n, 0);
});

test('expired request: view reports expired, decide and consume are refused', () => {
  const { db, audit } = fixture();
  const counter = { n: 0 };
  const { ownerToken: token, resumeToken, id } = appr.createRequest({ db, identity: ident(), origin: 'web', audit, ttlSeconds: 60 });
  db.prepare('UPDATE login_approval_requests SET expires_at=? WHERE id=?')
    .run(new Date(Date.now() - 1000).toISOString(), id);
  assert.equal(appr.viewRequest({ db, token }).status, 'expired');
  assert.throws(() => appr.decide({ db, token, decision: 'approve', decidedBy: 'owner', audit }),
    (e) => e.code === 'APPROVAL_EXPIRED');
  assert.throws(() => appr.consume({ db, token: resumeToken, identity: ident(), issueSession: makeSessionFactory(counter), audit }),
    (e) => e.code === 'APPROVAL_REQUEST_EXPIRED' && e.httpStatus === 410);
  assert.equal(db.prepare('SELECT status FROM login_approval_requests WHERE id=?').get(id).status, 'expired');
  assert.equal(counter.n, 0);
});

test('expiry sweep closes abandoned pending requests', () => {
  const { db, audit } = fixture();
  appr.createRequest({ db, identity: ident(), origin: 'web', audit });
  const changed = appr.expireSweep(db, Date.now() + 16 * 60 * 1000);
  assert.equal(changed, 1);
  assert.equal(appr.expireSweep(db, Date.now() + 16 * 60 * 1000), 0, 'idempotent');
});

test('double decision is refused (concurrent owner clicks)', () => {
  const { db, audit } = fixture();
  const { ownerToken: token, resumeToken } = appr.createRequest({ db, identity: ident(), origin: 'web', audit });
  appr.decide({ db, token, decision: 'approve', decidedBy: 'owner', audit });
  assert.throws(() => appr.decide({ db, token, decision: 'approve', decidedBy: 'owner', audit }),
    (e) => e.code === 'APPROVAL_APPROVED');
  assert.throws(() => appr.decide({ db, token, decision: 'reject', decidedBy: 'owner', audit }),
    (e) => e.code === 'APPROVAL_APPROVED');
});

test('identity swap after approval is refused and does not burn the approval', () => {
  const { db, audit } = fixture();
  const counter = { n: 0 };
  const { ownerToken: token, resumeToken, id } = appr.createRequest({ db, identity: ident(), origin: 'web', audit });
  appr.decide({ db, token, decision: 'approve', decidedBy: 'owner', audit });
  assert.throws(
    () => appr.consume({ db, token: resumeToken, identity: ident({ subject: 'attacker-sub' }), issueSession: makeSessionFactory(counter), audit }),
    (e) => e.code === 'APPROVAL_IDENTITY_MISMATCH'
  );
  assert.throws(
    () => appr.consume({ db, token: resumeToken, identity: ident({ email: 'other@example.test' }), issueSession: makeSessionFactory(counter), audit }),
    (e) => e.code === 'APPROVAL_IDENTITY_MISMATCH'
  );
  assert.equal(counter.n, 0);
  assert.equal(db.prepare('SELECT status FROM login_approval_requests WHERE id=?').get(id).status, 'approved');
  const ok = appr.consume({ db, token: resumeToken, identity: ident(), issueSession: makeSessionFactory(counter), audit });
  assert.equal(ok.session.token.startsWith('st_'), true);
});

test('failed session issuance is recorded and never returns a token', () => {
  const { db, audit, events } = fixture();
  const { ownerToken: token, resumeToken } = appr.createRequest({ db, identity: ident(), origin: 'web', audit });
  appr.decide({ db, token, decision: 'approve', decidedBy: 'owner', audit });
  const { requestId: id } = appr.viewRequest({ db, token });
  assert.throws(
    () => appr.consume({ db, token: resumeToken, identity: ident(), issueSession: () => { throw new Error('db down'); }, audit }),
    (e) => e.code === 'APPROVAL_SESSION_ISSUE_FAILED'
  );
  assert.equal(db.prepare('SELECT status,consumed_at,consumed_session_hash FROM login_approval_requests WHERE id=?').get(id).status, 'approved',
    "failed issuance restores the owner's approval for retry");
  assert.equal(db.prepare('SELECT consumed_at FROM login_approval_requests WHERE id=?').get(id).consumed_at, null);
  const retry = appr.consume({ db, token: resumeToken, identity: ident(), issueSession: makeSessionFactory({ n: 0 }), audit });
  assert.equal(retry.session.token.startsWith('st_'), true, 'same approved identity can retry successfully');
  assert.equal(events.some((e) => e.action === 'login_approval.session_issue_failed'), true);
});

test('unverified email and bad origin are rejected before any row exists', () => {
  const { db, audit } = fixture();
  assert.throws(() => appr.createRequest({ db, identity: ident({ emailVerified: false }), origin: 'web', audit }),
    (e) => e.code === 'OIDC_VERIFIED_EMAIL_REQUIRED');
  assert.throws(() => appr.createRequest({ db, identity: ident(), origin: 'desktop', audit }),
    (e) => e.code === 'APPROVAL_ORIGIN_INVALID');
  assert.throws(() => appr.createRequest({ db, identity: ident({ subject: '' }), origin: 'web', audit }),
    (e) => e.code === 'OIDC_SUBJECT_MISSING');
  const n = db.prepare('SELECT COUNT(*) c FROM login_approval_requests').get().c;
  assert.equal(n, 0);
});

test('web and mobile paths share one gate and stay independent', () => {
  const { db, audit } = fixture();
  const web = appr.createRequest({ db, identity: ident(), origin: 'web', audit });
  const mob = appr.createRequest({ db, identity: ident(), origin: 'mobile', audit });
  assert.notEqual(web.id, mob.id);
  appr.decide({ db, token: web.ownerToken, decision: 'approve', decidedBy: 'owner', audit });
  assert.equal(appr.viewRequest({ db, token: mob.ownerToken }).status, 'pending');
  assert.throws(() => appr.consume({ db, token: mob.resumeToken, identity: ident(), issueSession: () => ({ token: 't' }), audit }),
    (e) => e.code === 'APPROVAL_PENDING_OWNER_DECISION');
});

test('owner decision bearer cannot be used as requester continuation credential', () => {
  const { db, audit } = fixture();
  const counter = { n: 0 };
  const { ownerToken, resumeToken } = appr.createRequest({ db, identity: ident(), origin: 'web', audit });
  assert.notEqual(ownerToken, resumeToken);
  assert.throws(
    () => appr.consume({ db, token: ownerToken, identity: ident(), issueSession: makeSessionFactory(counter), audit }),
    (e) => e.code === 'APPROVAL_REQUEST_NOT_FOUND'
  );
  assert.throws(
    () => appr.decide({ db, token: resumeToken, decision: 'approve', decidedBy: 'owner', audit }),
    (e) => e.code === 'APPROVAL_REQUEST_NOT_FOUND'
  );
  assert.equal(counter.n, 0);
});

test('unknown/blank token is refused', () => {
  const { db } = fixture();
  assert.throws(() => appr.viewRequest({ db, token: 'short' }), (e) => e.code === 'APPROVAL_TOKEN_INVALID');
  assert.throws(() => appr.viewRequest({ db, token: 'a'.repeat(43) }), (e) => e.code === 'APPROVAL_REQUEST_NOT_FOUND');
});

test('resend transport: correct endpoint/headers/payload, token never returned', async () => {
  const calls = [];
  const fetchImpl = async (url, init) => { calls.push({ url, init }); return { ok: true, json: async () => ({ id: 're_msg_123' }) }; };
  const out = await appr.sendApprovalEmail({
    to: 'mosamiryamany@gmail.com', token: 'tok_'.padEnd(43, 'a'), requestId: 'lar_1',
    provider: 'google', origin: 'web', apiKey: 're_unit_test_key', from: 'no-reply@opscore.test',
    baseUrl: 'https://opscore-platform.vercel.app', fetchImpl
  });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'https://api.resend.com/emails');
  assert.equal(calls[0].init.method, 'POST');
  assert.equal(calls[0].init.headers.authorization, 'Bearer re_unit_test_key');
  const body = JSON.parse(calls[0].init.body);
  assert.deepEqual(body.to, ['mosamiryamany@gmail.com']);
  assert.match(body.text, /\/api\/v1\/auth\/owner-approval#token=/);
  assert.equal(JSON.stringify(out).includes('re_unit_test_key'), false);
});

test('email outage is surfaced, never swallowed', async () => {
  const throwing = async () => { throw new Error('ECONNRESET'); };
  await assert.rejects(
    appr.sendApprovalEmail({ to: 'a@b.test', token: 'x'.repeat(43), requestId: 'r', provider: 'apple', origin: 'web', apiKey: 'k', from: 'f@t.test', fetchImpl: throwing }),
    (e) => e.code === 'EMAIL_TRANSPORT_FAILED'
  );
  const rejected = async () => ({ ok: false, status: 422 });
  await assert.rejects(
    appr.sendApprovalEmail({ to: 'a@b.test', token: 'x'.repeat(43), requestId: 'r', provider: 'apple', origin: 'web', apiKey: 'k', from: 'f@t.test', fetchImpl: rejected }),
    (e) => e.code === 'EMAIL_TRANSPORT_REJECTED'
  );
  await assert.rejects(
    appr.sendApprovalEmail({ to: 'a@b.test', token: 'x'.repeat(43), requestId: 'r', provider: 'apple', origin: 'web', apiKey: '', from: 'f@t.test' }),
    (e) => e.code === 'EMAIL_PROVIDER_NOT_CONFIGURED'
  );
});
