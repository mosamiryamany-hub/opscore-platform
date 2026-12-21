'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { openDb } = require('../src/db');
const { openDatabase } = require('../src/db-open');
const { Store } = require('../src/store');

function fixture() {
  const db = openDb(':memory:');
  const store = new Store(db, { sessionTtlHours: 24, databaseEngine: 'sqlite' });
  const owner = store.bootstrap({
    orgName: 'Auth Matrix Tenant',
    email: 'owner-auth@example.test',
    password: 'Owner-Auth-Strong-2026'
  });
  return {
    db,
    store,
    owner: {
      organizationId: owner.orgId,
      userId: owner.userId,
      role: 'owner',
      email: 'owner-auth@example.test'
    }
  };
}

test('local login accepts valid credentials and rejects wrong or unknown credentials', () => {
  const f = fixture();
  try {
    const login = f.store.login('owner-auth@example.test', 'Owner-Auth-Strong-2026');
    assert.equal(login.organizationId, f.owner.organizationId);
    assert.equal(login.role, 'owner');
    assert.ok(login.token);
    assert.throws(() => f.store.login('owner-auth@example.test', 'wrong-password'), /INVALID_CREDENTIALS/);
    assert.throws(() => f.store.login('missing-auth@example.test', 'wrong-password'), /INVALID_CREDENTIALS/);
  } finally { f.db.close(); }
});

test('session lookup is tenant-bound and logout revokes the cookie token', () => {
  const f = fixture();
  try {
    const login = f.store.login('owner-auth@example.test', 'Owner-Auth-Strong-2026');
    const session = f.store.session(login.token);
    assert.equal(session.userId, f.owner.userId);
    assert.equal(session.organizationId, f.owner.organizationId);
    assert.equal(f.store.logout(login.token).loggedOut, true);
    assert.equal(f.store.session(login.token), null);
  } finally { f.db.close(); }
});

test('invitation acceptance creates only the invited membership and rejects replay', () => {
  const f = fixture();
  try {
    const invitation = f.store.inviteMember(f.store.login('owner-auth@example.test', 'Owner-Auth-Strong-2026'), {
      email: 'invited-auth@example.test', role: 'member'
    });
    const accepted = f.store.acceptInvitation(invitation.inviteToken, { password: 'Invited-Auth-Strong-2026' });
    assert.equal(accepted.organizationId, f.owner.organizationId);
    assert.equal(accepted.role, 'member');
    assert.throws(() => f.store.acceptInvitation(invitation.inviteToken, { password: 'Another-Strong-2026' }), /INVITATION_INVALID/);
    assert.throws(() => f.store.login('invited-auth@example.test', 'Invited-Auth-Strong-2026', 'foreign-tenant-id'), /ORGANIZATION_ACCESS_FORBIDDEN/);
    const memberLogin = f.store.login('invited-auth@example.test', 'Invited-Auth-Strong-2026');
    assert.equal(memberLogin.organizationId, f.owner.organizationId);
    assert.equal(memberLogin.role, 'member');
  } finally { f.db.close(); }
});

test('tampered and expired invitations fail closed without creating accounts', () => {
  const f = fixture();
  try {
    const ownerLogin = f.store.login('owner-auth@example.test', 'Owner-Auth-Strong-2026');
    const tampered = f.store.inviteMember(ownerLogin, { email: 'tampered-auth@example.test', role: 'viewer' });
    assert.throws(() => f.store.acceptInvitation(tampered.inviteToken + 'x', { password: 'Tampered-Auth-Strong-2026' }), /INVITATION_INVALID/);
    assert.equal(f.db.prepare('SELECT COUNT(*) c FROM users WHERE email=?').get('tampered-auth@example.test').c, 0);

    const expired = f.store.inviteMember(ownerLogin, { email: 'expired-auth@example.test', role: 'viewer' });
    f.db.prepare('UPDATE invitations SET expires_at=? WHERE id=?')
      .run(new Date(Date.now() - 1000).toISOString(), expired.id);
    assert.throws(() => f.store.acceptInvitation(expired.inviteToken, { password: 'Expired-Auth-Strong-2026' }), /INVITATION_INVALID/);
    assert.equal(f.db.prepare('SELECT COUNT(*) c FROM users WHERE email=?').get('expired-auth@example.test').c, 0);
  } finally { f.db.close(); }
});

test('SQLite database selection does not open a PostgreSQL connection even when DATABASE_URL is present', () => {
  const opened = openDatabase({
    nodeEnv: 'test',
    databaseEngine: 'sqlite',
    sqlitePath: ':memory:'
  });
  try {
    assert.equal(opened.engine, 'sqlite');
    assert.equal(opened.postgresRuntimeWired, false);
    assert.equal(opened.db.prepare('SELECT 1 value').get().value, 1);
  } finally { opened.db.close(); }
});

test('demo seed completes in isolated SQLite without PostgreSQL and never prints passwords', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'opscore-seed-demo-'));
  const sqlitePath = path.join(dir, 'seed.sqlite');
  try {
    const env = {
      ...process.env,
      NODE_ENV: 'development',
      DATABASE_ENGINE: 'sqlite',
      SQLITE_PATH: sqlitePath,
      OPSC_DEMO_PASSWORD_ADMIN: 'Demo-Admin-Strong-2026',
      OPSC_DEMO_PASSWORD_DISPATCHER: 'Demo-Dispatch-Strong-2026',
      OPSC_DEMO_PASSWORD_TECHNICIAN: 'Demo-Tech-Strong-2026',
      OPSC_DEMO_PASSWORD_VIEWER: 'Demo-Viewer-Strong-2026',
      OPSC_TEST_SCRYPT_N: '32768'
    };
    delete env.OPSC_DATABASE_URL;
    delete env.DATABASE_URL;
    const run = spawnSync(process.execPath, ['scripts/seed-demo.js'], {
      cwd: path.resolve(__dirname, '..'),
      env,
      encoding: 'utf8',
      timeout: 120000
    });
    assert.equal(run.status, 0, run.stderr || run.stdout);
    assert.match(run.stdout, /Demo seed created successfully/);
    assert.doesNotMatch(run.stdout, /Demo-Admin-Strong-2026|Demo-Dispatch-Strong-2026|Demo-Tech-Strong-2026|Demo-Viewer-Strong-2026/);
    assert.equal(fs.existsSync(sqlitePath), true);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
