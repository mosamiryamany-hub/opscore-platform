'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');
const { spawnSync, spawn } = require('node:child_process');
const { openDb } = require('../src/db');
const { id, now, hashPassword, hashToken } = require('../src/security');

const backend = path.resolve(__dirname, '..');
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

async function freePort() {
  const server = net.createServer();
  await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  await new Promise(resolve => server.close(resolve));
  return port;
}

test('HTTP auth contract: cookie/no-cookie /me, invalid login, invitations, OIDC gate and logout revocation', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'opscore-auth-http-'));
  const sqlitePath = path.join(dir, 'auth.sqlite');
  const port = await freePort();
  const origin = 'http://127.0.0.1:' + port;
  const env = {
    ...process.env,
    NODE_ENV: 'test',
    DATABASE_ENGINE: 'sqlite',
    SQLITE_PATH: sqlitePath,
    PORT: String(port),
    HOST: '127.0.0.1',
    PUBLIC_ORIGIN: origin,
    OPSC_TEST_SCRYPT_N: '32768',
    OPSC_DEMO_PASSWORD_ADMIN: 'Demo-Admin-Strong-2026',
    OPSC_DEMO_PASSWORD_DISPATCHER: 'Demo-Dispatch-Strong-2026',
    OPSC_DEMO_PASSWORD_TECHNICIAN: 'Demo-Tech-Strong-2026',
    OPSC_DEMO_PASSWORD_VIEWER: 'Demo-Viewer-Strong-2026'
  };
  delete env.OPSC_DATABASE_URL;
  delete env.DATABASE_URL;

  const seed = spawnSync(process.execPath, ['scripts/seed-demo.js'], { cwd: backend, env, encoding: 'utf8', timeout: 120000 });
  assert.equal(seed.status, 0, seed.stderr || seed.stdout);
  assert.match(seed.stdout, /Demo seed created successfully/);

  const previousSqlitePath = process.env.SQLITE_PATH;
  const previousDatabaseEngine = process.env.DATABASE_ENGINE;
  const previousOpscDatabaseUrl = process.env.OPSC_DATABASE_URL;
  const previousDatabaseUrl = process.env.DATABASE_URL;
  process.env.DATABASE_ENGINE = 'sqlite';
  process.env.SQLITE_PATH = sqlitePath;
  delete process.env.OPSC_DATABASE_URL;
  delete process.env.DATABASE_URL;

  const fixtureDb = openDb();
  const tenantB = { organizationId: id('org'), userId: id('usr'), createdAt: now() };
  fixtureDb.prepare('INSERT INTO organizations (id,name,created_at) VALUES (?,?,?)')
    .run(tenantB.organizationId, 'Second Isolated Demo Tenant', tenantB.createdAt);
  fixtureDb.prepare('INSERT INTO users (id,email,password_hash,status,created_at) VALUES (?,?,?,?,?)')
    .run(tenantB.userId, 'admin2@demo.opscore.invalid', hashPassword('Demo-Second-Strong-2026'), 'active', tenantB.createdAt);
  fixtureDb.prepare('INSERT INTO memberships (user_id,organization_id,role,created_at) VALUES (?,?,?,?)')
    .run(tenantB.userId, tenantB.organizationId, 'owner', tenantB.createdAt);
  fixtureDb.close();

  const child = spawn(process.execPath, ['src/server.js'], { cwd: backend, env, stdio: ['ignore', 'pipe', 'pipe'] });
  let oidcChild = null;
  let serverOutput = '';
  child.stdout.on('data', chunk => { serverOutput += chunk.toString(); });
  child.stderr.on('data', chunk => { serverOutput += chunk.toString(); });
  t.after(async () => {
    if (child.exitCode === null && child.signalCode === null) child.kill('SIGTERM');
    await Promise.race([new Promise(resolve => child.once('exit', resolve)), sleep(5000)]);
    if (oidcChild && oidcChild.exitCode === null && oidcChild.signalCode === null) oidcChild.kill('SIGTERM');
    if (oidcChild) await Promise.race([new Promise(resolve => oidcChild.once('exit', resolve)), sleep(5000)]);
    fs.rmSync(dir, { recursive: true, force: true });
    if (previousSqlitePath === undefined) delete process.env.SQLITE_PATH; else process.env.SQLITE_PATH = previousSqlitePath;
    if (previousDatabaseEngine === undefined) delete process.env.DATABASE_ENGINE; else process.env.DATABASE_ENGINE = previousDatabaseEngine;
    if (previousOpscDatabaseUrl === undefined) delete process.env.OPSC_DATABASE_URL; else process.env.OPSC_DATABASE_URL = previousOpscDatabaseUrl;
    if (previousDatabaseUrl === undefined) delete process.env.DATABASE_URL; else process.env.DATABASE_URL = previousDatabaseUrl;
  });

  const request = async (route, options = {}) => fetch(origin + route, {
    ...options,
    headers: {
      ...(options.body ? { 'content-type': 'application/json' } : {}),
      ...(options.method === 'POST' ? { origin, referer: origin + '/' } : {}),
      ...(options.headers || {})
    },
    signal: AbortSignal.timeout(5000)
  });
  let ready = false;
  for (let i = 0; i < 60; i++) {
    if (child.exitCode !== null) break;
    try {
      const response = await request('/api/health');
      if (response.ok) { ready = true; break; }
    } catch { /* server is still starting */ }
    await sleep(100);
  }
  assert.equal(ready, true, 'server did not become ready: ' + serverOutput.slice(-3000));

  const noCookie = await request('/api/v1/me');
  assert.equal(noCookie.status, 401, 'no-cookie /me must be unauthorized');

  const invalid = await request('/api/v1/auth/login', {
    method: 'POST', body: JSON.stringify({ email: 'admin@demo.opscore.invalid', password: 'wrong-password' })
  });
  assert.notEqual(invalid.status, 200, 'wrong password must not create a session');

  const login = await request('/api/v1/auth/login', {
    method: 'POST', body: JSON.stringify({ email: 'admin@demo.opscore.invalid', password: 'Demo-Admin-Strong-2026' })
  });
  assert.equal(login.status, 200, await login.text());
  const setCookie = login.headers.get('set-cookie') || '';
  const cookie = setCookie.split(';')[0];
  assert.match(cookie, /^__Host-opscore_session=/, 'web login must issue the HttpOnly session cookie');
  const ownerMe = await request('/api/v1/me', { headers: { cookie } });
  assert.equal(ownerMe.status, 200);
  const ownerProfile = await ownerMe.json();
  assert.equal(ownerProfile.user.email, 'admin@demo.opscore.invalid');

  const tenantACustomerResponse = await request('/api/v1/customers', { method: 'POST', headers: { cookie }, body: JSON.stringify({ name: 'Tenant A Private Customer', email: 'private-a@example.test' }) });
  assert.equal(tenantACustomerResponse.status, 201);
  const tenantACustomer = await tenantACustomerResponse.json();

  const oidcConfig = await request('/api/v1/auth/oidc/config');
  assert.equal(oidcConfig.status, 200);
  const oidcStatus = await oidcConfig.json();
  assert.equal(oidcStatus.enabled, false);
  assert.equal(oidcStatus.reason, 'AUTH_MODE_OIDC_REQUIRED');
  const oidcStart = await request('/api/v1/auth/oidc/start?provider=google');
  assert.notEqual(oidcStart.status, 200, 'OIDC start must remain blocked in local-auth mode');

  const publicSignup = await request('/api/v1/auth/signup', { method: 'POST', body: JSON.stringify({ email: 'public-signup@example.test', password: 'Public-Signup-Strong-2026' }) });
  assert.notEqual(publicSignup.status, 200, 'public signup must remain disabled');

  const expiredInviteResponse = await request('/api/v1/invitations', { method: 'POST', headers: { cookie }, body: JSON.stringify({ email: 'expired-invite@example.test', role: 'member' }) });
  assert.equal(expiredInviteResponse.status, 201);
  const expiredInvite = await expiredInviteResponse.json();
  const expiryDb = openDb();
  expiryDb.prepare('UPDATE invitations SET expires_at=? WHERE id=?').run(new Date(Date.now() - 60000).toISOString(), expiredInvite.id);
  expiryDb.close();
  const expiredAccept = await request('/api/v1/auth/invitations/accept', { method: 'POST', body: JSON.stringify({ inviteToken: expiredInvite.inviteToken, password: 'Expired-Invite-Strong-2026' }) });
  assert.notEqual(expiredAccept.status, 200, 'expired invitation must be rejected');

  const inviteResponse = await request('/api/v1/invitations', {
    method: 'POST', headers: { cookie }, body: JSON.stringify({ email: 'invite-http@example.test', role: 'member' })
  });
  assert.equal(inviteResponse.status, 201);
  const invite = await inviteResponse.json();
  assert.ok(invite.inviteToken);

  const tampered = await request('/api/v1/auth/invitations/accept', {
    method: 'POST', body: JSON.stringify({ inviteToken: invite.inviteToken + 'x', password: 'Invite-HTTP-Strong-2026' })
  });
  assert.notEqual(tampered.status, 200);

  const acceptedResponse = await request('/api/v1/auth/invitations/accept', {
    method: 'POST', body: JSON.stringify({ inviteToken: invite.inviteToken, password: 'Invite-HTTP-Strong-2026' })
  });
  assert.equal(acceptedResponse.status, 200);
  const accepted = await acceptedResponse.json();
  assert.equal(accepted.organizationId, ownerProfile.organization.id);
  assert.equal(accepted.role, 'member');

  const replay = await request('/api/v1/auth/invitations/accept', {
    method: 'POST', body: JSON.stringify({ inviteToken: invite.inviteToken, password: 'Invite-HTTP-Strong-2026' })
  });
  assert.notEqual(replay.status, 200, 'invitation replay must be rejected');

  const tenantBLogin = await request('/api/v1/auth/login', { method: 'POST', body: JSON.stringify({ email: 'admin2@demo.opscore.invalid', password: 'Demo-Second-Strong-2026' }) });
  assert.equal(tenantBLogin.status, 200);
  const tenantBCookie = (tenantBLogin.headers.get('set-cookie') || '').split(';')[0];
  const tenantBMe = await request('/api/v1/me', { headers: { cookie: tenantBCookie } });
  assert.equal(tenantBMe.status, 200);
  const tenantBProfile = await tenantBMe.json();
  assert.equal(tenantBProfile.organization.id, tenantB.organizationId);
  assert.notEqual(tenantBProfile.organization.id, ownerProfile.organization.id);
  const tenantBCustomers = await request('/api/v1/customers', { headers: { cookie: tenantBCookie } });
  assert.equal(tenantBCustomers.status, 200);
  const tenantBCustomerRows = await tenantBCustomers.json();
  assert.equal(tenantBCustomerRows.some(row => row.id === tenantACustomer.id), false, 'tenant B must not read tenant A customer');

  const memberLogin = await request('/api/v1/auth/login', {
    method: 'POST', body: JSON.stringify({ email: 'invite-http@example.test', password: 'Invite-HTTP-Strong-2026' })
  });
  assert.equal(memberLogin.status, 200);
  const memberCookie = (memberLogin.headers.get('set-cookie') || '').split(';')[0];
  const memberMe = await request('/api/v1/me', { headers: { cookie: memberCookie } });
  assert.equal(memberMe.status, 200);
  const memberProfile = await memberMe.json();
  assert.equal(memberProfile.organization.id, ownerProfile.organization.id);
  assert.equal(memberProfile.role, 'member');

  const expiryLogin = await request('/api/v1/auth/login', { method: 'POST', body: JSON.stringify({ email: 'admin@demo.opscore.invalid', password: 'Demo-Admin-Strong-2026' }) });
  assert.equal(expiryLogin.status, 200);
  const expiryCookie = (expiryLogin.headers.get('set-cookie') || '').split(';')[0];
  const expiryToken = expiryCookie.slice(expiryCookie.indexOf('=') + 1);
  const sessionDb = openDb();
  sessionDb.prepare('UPDATE sessions SET expires_at=? WHERE token_hash=?').run(new Date(Date.now() - 60000).toISOString(), hashToken(expiryToken));
  sessionDb.close();
  const expiredSession = await request('/api/v1/me', { headers: { cookie: expiryCookie } });
  assert.equal(expiredSession.status, 401, 'expired session must not authenticate');

  const logout = await request('/api/v1/auth/logout', { method: 'POST', headers: { cookie } });
  assert.equal(logout.status, 200);
  const afterLogout = await request('/api/v1/me', { headers: { cookie } });
  assert.equal(afterLogout.status, 401, 'revoked cookie must not authenticate');

  child.kill('SIGTERM');
  await Promise.race([new Promise(resolve => child.once('exit', resolve)), sleep(5000)]);
  const oidcPort = await freePort();
  const oidcOrigin = 'http://127.0.0.1:' + oidcPort;
  const oidcEnv = { ...env, PORT: String(oidcPort), PUBLIC_ORIGIN: oidcOrigin, AUTH_MODE: 'oidc', OIDC_ISSUER: 'https://issuer.example', OIDC_AUDIENCE: 'opscore-test' };
  delete oidcEnv.OPSC_IDENTITY_OWNER_EMAIL;
  delete oidcEnv.OIDC_CLIENT_SECRET;
  delete oidcEnv.OIDC_STATE_SECRET;
  delete oidcEnv.OIDC_REDIRECT_URI;
  oidcChild = spawn(process.execPath, ['src/server.js'], { cwd: backend, env: oidcEnv, stdio: ['ignore', 'pipe', 'pipe'] });
  let oidcOutput = '';
  oidcChild.stdout.on('data', chunk => { oidcOutput += chunk.toString(); });
  oidcChild.stderr.on('data', chunk => { oidcOutput += chunk.toString(); });
  let oidcReady = false;
  for (let i = 0; i < 60; i++) {
    if (oidcChild.exitCode !== null) break;
    try {
      const response = await fetch(oidcOrigin + '/api/health', { signal: AbortSignal.timeout(5000) });
      if (response.ok) { oidcReady = true; break; }
    } catch { /* OIDC-mode server is still starting */ }
    await sleep(100);
  }
  assert.equal(oidcReady, true, 'OIDC-mode server did not become ready: ' + oidcOutput.slice(-3000));
  const gatedConfig = await fetch(oidcOrigin + '/api/v1/auth/oidc/config');
  assert.equal(gatedConfig.status, 200);
  const gatedConfigBody = await gatedConfig.json();
  assert.equal(gatedConfigBody.enabled, false);
  assert.equal(gatedConfigBody.reason, 'OWNER_APPROVAL_EMAIL_NOT_CONFIGURED');
  const gatedStart = await fetch(oidcOrigin + '/api/v1/auth/oidc/start?provider=google');
  assert.notEqual(gatedStart.status, 200, 'OIDC start must fail closed until provider and owner approval are configured');
  const forgedApproval = await fetch(oidcOrigin + '/api/v1/auth/owner-approval', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded', origin: oidcOrigin, referer: oidcOrigin + '/' },
    body: 'token=forged-approval-token&decision=approve',
    signal: AbortSignal.timeout(5000)
  });
  assert.notEqual(forgedApproval.status, 200, 'forged owner approval must never be accepted');
});
