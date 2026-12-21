'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');
const { spawnSync, spawn } = require('node:child_process');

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

  const child = spawn(process.execPath, ['src/server.js'], { cwd: backend, env, stdio: ['ignore', 'pipe', 'pipe'] });
  let serverOutput = '';
  child.stdout.on('data', chunk => { serverOutput += chunk.toString(); });
  child.stderr.on('data', chunk => { serverOutput += chunk.toString(); });
  t.after(async () => {
    if (child.exitCode === null && child.signalCode === null) child.kill('SIGTERM');
    await Promise.race([new Promise(resolve => child.once('exit', resolve)), sleep(5000)]);
    fs.rmSync(dir, { recursive: true, force: true });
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

  const oidcConfig = await request('/api/v1/auth/oidc/config');
  assert.equal(oidcConfig.status, 200);
  const oidcStatus = await oidcConfig.json();
  assert.equal(oidcStatus.enabled, false);
  assert.equal(oidcStatus.reason, 'AUTH_MODE_OIDC_REQUIRED');
  const oidcStart = await request('/api/v1/auth/oidc/start?provider=google');
  assert.notEqual(oidcStart.status, 200, 'OIDC start must remain blocked in local-auth mode');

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

  const logout = await request('/api/v1/auth/logout', { method: 'POST', headers: { cookie } });
  assert.equal(logout.status, 200);
  const afterLogout = await request('/api/v1/me', { headers: { cookie } });
  assert.equal(afterLogout.status, 401, 'revoked cookie must not authenticate');
});
