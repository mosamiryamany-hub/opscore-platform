'use strict';

const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { hashPasswordAsync } = require('../src/security');

const backendRoot = path.resolve(__dirname, '..');
const serverEntry = path.join(backendRoot, 'src', 'server.js');

async function freePort() {
  const probe = net.createServer();
  await new Promise((resolve, reject) => probe.once('error', reject).listen(0, '127.0.0.1', resolve));
  const port = probe.address().port;
  await new Promise((resolve, reject) => probe.close(error => error ? reject(error) : resolve()));
  return port;
}

async function waitForServer(child, baseUrl, getDiagnostics) {
  const deadline = Date.now() + 30000;
  let lastError;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw new Error('AUTH_FIXTURE_SERVER_EXITED_EARLY:' + getDiagnostics());
    try {
      const response = await fetch(baseUrl + '/api/health', { signal: AbortSignal.timeout(1500) });
      if (response.status < 500) return;
    } catch (error) {
      lastError = error;
    }
    await new Promise(resolve => setTimeout(resolve, 250));
  }
  throw new Error('AUTH_FIXTURE_SERVER_START_TIMEOUT:' + (lastError?.cause?.code || lastError?.name || 'NO_RESPONSE') + ':' + getDiagnostics());
}

async function seedLocalLoginFixture(dbPath) {
  const db = new DatabaseSync(dbPath);
  try {
    db.exec('PRAGMA busy_timeout = 5000');
    const createdAt = new Date().toISOString();
    const passwordHash = await hashPasswordAsync('OpsCore-Fixture-Login-2026!');
    db.prepare('INSERT INTO organizations (id,name,created_at) VALUES (?,?,?)').run('org-auth-fixture', 'Authentication Integration Fixture', createdAt);
    db.prepare('INSERT INTO users (id,email,password_hash,status,created_at) VALUES (?,?,?,?,?)').run('user-auth-fixture', 'auth-fixture@example.test', passwordHash, 'active', createdAt);
    db.prepare('INSERT INTO memberships (user_id,organization_id,role,created_at) VALUES (?,?,?,?)').run('user-auth-fixture', 'org-auth-fixture', 'owner', createdAt);
  } finally {
    db.close();
  }
}

async function runMode(mode) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'opscore-auth-server-'));
  const port = await freePort();
  const baseUrl = 'http://127.0.0.1:' + port;
  const child = spawn(process.execPath, [serverEntry], {
    cwd: backendRoot,
    env: {
      ...process.env,
      NODE_ENV: 'test',
      AUTH_MODE: mode,
      HOST: '127.0.0.1',
      PORT: String(port),
      PUBLIC_ORIGIN: baseUrl,
      SQLITE_PATH: path.join(dir, 'auth-fixture.sqlite'),
      DATABASE_ENGINE: 'sqlite',
      DATABASE_URL: '',
      OPSC_DATABASE_URL: '',
      OPSC_REPOSITORY_PATH: dir,
      OPSC_RELEASE_VERIFICATION_ROOT: dir,
      OIDC_ISSUER: ['oidc', 'hybrid'].includes(mode) ? 'https://identity.example.test' : '',
      OIDC_AUDIENCE: ['oidc', 'hybrid'].includes(mode) ? 'opscore-auth-fixture' : '',
      OIDC_CLIENT_SECRET: ['oidc', 'hybrid'].includes(mode) ? 'fixture-client-secret-not-used-for-network' : '',
      OIDC_STATE_SECRET: ['oidc', 'hybrid'].includes(mode) ? 'fixture-state-secret-at-least-thirty-two-bytes' : '',
      OIDC_REDIRECT_URI: ['oidc', 'hybrid'].includes(mode) ? baseUrl + '/api/v1/auth/oidc/callback' : '',
      OPSC_EMAIL_OTP_SECRET: mode === 'hybrid' ? 'fixture-email-otp-secret-at-least-thirty-two-bytes' : '',
      OPSC_NOTIFY_EMAIL_PROVIDER: '',
      OPSC_NOTIFY_EMAIL_API_KEY: '',
      OPSC_NOTIFY_EMAIL_FROM: '',
      OPSC_IDENTITY_OWNER_EMAIL: ''
    },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  let stdout = '';
  let stderr = '';
  child.stdout.on('data', chunk => { stdout = (stdout + chunk.toString()).slice(-4000); });
  child.stderr.on('data', chunk => { stderr = (stderr + chunk.toString()).slice(-4000); });
  child.on('error', error => { stderr = (stderr + '\\nSPAWN_ERROR:' + error.message).slice(-4000); });
  const diagnostics = () => JSON.stringify({ exitCode: child.exitCode, signalCode: child.signalCode, stdout, stderr });
  try {
    await waitForServer(child, baseUrl, diagnostics);
    if (mode === 'local' || mode === 'hybrid') await seedLocalLoginFixture(path.join(dir, 'auth-fixture.sqlite'));
    const configResponse = await fetch(baseUrl + '/api/v1/auth/oidc/config', {
      headers: { accept: 'application/json' }
    });
    assert.equal(configResponse.status, 200, mode + ': auth config endpoint is served by the real backend');
    const config = await configResponse.json();

    const loginResponse = await fetch(baseUrl + '/api/v1/auth/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify(mode === 'local' ? {
        email: 'auth-fixture@example.test',
        password: 'OpsCore-Fixture-Login-2026!',
        organizationId: 'org-auth-fixture'
      } : {
        email: 'auth-fixture@example.test',
        password: 'fixture-invalid-password',
        organizationId: 'org-auth-fixture'
      })
    });
    const login = await loginResponse.json();

    if (mode === 'local') {
      assert.deepEqual(config, { enabled: false, reason: 'AUTH_MODE_OIDC_REQUIRED' });
      assert.equal(loginResponse.status, 200, 'local mode authenticates the seeded fixture user through the real backend');
      assert.equal(login?.user?.email, 'auth-fixture@example.test');
      assert.equal(login?.organization?.id, 'org-auth-fixture');
      assert.equal(login?.role, 'owner');
      const setCookie = loginResponse.headers.get('set-cookie') || '';
      const sessionCookie = setCookie.match(/__Host-opscore_session=([^;]+)/)?.[0];
      assert.ok(sessionCookie, 'successful local login issues the HttpOnly session cookie');
      const meResponse = await fetch(baseUrl + '/api/v1/me', { headers: { cookie: sessionCookie } });
      assert.equal(meResponse.status, 200, 'the real backend accepts the newly issued session cookie');
      const me = await meResponse.json();
      assert.equal(me?.user?.email, 'auth-fixture@example.test');
      assert.equal(me?.organization?.id, 'org-auth-fixture');
      return {
        mode,
        config: 'AUTH_MODE_OIDC_REQUIRED',
        login: 'REAL_BACKEND_LOGIN_AND_SESSION_COOKIE: PASS',
        me: 'REAL_BACKEND_SESSION_LOOKUP: PASS',
        status: loginResponse.status
      };
    }

    assert.equal(config.enabled, false, mode + ' mode stays fail-closed when owner-approval email is not configured in this isolated test');
    assert.equal(config.reason, 'OWNER_APPROVAL_EMAIL_NOT_CONFIGURED');
    assert.notEqual(config.reason, 'AUTH_MODE_OIDC_REQUIRED', mode + ' mode must never advertise local-password mode');
    assert.equal(loginResponse.status, 403, mode + ' mode blocks local web password login at the server boundary');
    assert.equal(login?.error?.code, 'OIDC_LOCAL_LOGIN_FORBIDDEN');

    if (mode === 'hybrid') {
      const otpConfigResponse = await fetch(baseUrl + '/api/v1/auth/otp/config', { headers: { accept: 'application/json' } });
      assert.equal(otpConfigResponse.status, 200);
      const otp = await otpConfigResponse.json();
      assert.equal(otp.mode, 'hybrid', 'hybrid mode must remain visible to the OTP surface');
      assert.equal(otp.enabled, false, 'OTP stays fail-closed without a configured email provider');
      assert.equal(otp.reason, 'EMAIL_PROVIDER_REQUIRED');

      const mobileOidcResponse = await fetch(baseUrl + '/api/v1/auth/oidc/mobile-start');
      assert.equal(mobileOidcResponse.status, 400, 'hybrid web mode does not enable native OIDC endpoints');
      const mobileOidc = await mobileOidcResponse.json();
      assert.equal(mobileOidc?.error?.code, 'AUTH_MODE_OIDC_REQUIRED');

      const mobileLoginResponse = await fetch(baseUrl + '/api/v1/auth/mobile-login', {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify({ email: 'auth-fixture@example.test', password: 'OpsCore-Fixture-Login-2026!', organizationId: 'org-auth-fixture' })
      });
      assert.equal(mobileLoginResponse.status, 200, 'hybrid web mode preserves the existing native mobile password endpoint');
      const mobileLogin = await mobileLoginResponse.json();
      assert.equal(mobileLogin?.user?.email, 'auth-fixture@example.test');
      assert.ok(mobileLogin?.token, 'native mobile password login still returns its existing token contract');
    }

    return {
      mode,
      config: config.reason || (config.enabled ? 'OIDC_ENABLED' : 'OIDC_DISABLED_FAIL_CLOSED'),
      login: 'OIDC_LOCAL_LOGIN_FORBIDDEN',
      otpMode: mode === 'hybrid' ? 'HYBRID_CONFIG_FAIL_CLOSED_WITHOUT_EMAIL_PROVIDER' : undefined,
      mobile: mode === 'hybrid' ? 'EXISTING_MOBILE_LOGIN_PRESERVED' : undefined,
      status: loginResponse.status
    };
  } finally {
    child.kill('SIGTERM');
    await Promise.race([
      new Promise(resolve => child.once('exit', resolve)),
      new Promise(resolve => setTimeout(resolve, 5000))
    ]);
    fs.rmSync(dir, { recursive: true, force: true });
    if (child.exitCode !== 0 && (stderr || stdout)) {
      process.stderr.write(diagnostics() + '\\n');
    }
  }
}

(async () => {
  const results = [];
  results.push(await runMode('local'));
  results.push(await runMode('oidc'));
  results.push(await runMode('hybrid'));
  console.log(JSON.stringify({
    schemaVersion: 'opscore.control-plane-auth-server-integration.v1',
    server: 'REAL CHILD-PROCESS BACKEND; ISOLATED TEMPORARY SQLITE DATABASES; NO PRODUCTION CREDENTIALS',
    tests: results.length,
    results
  }, null, 2));
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
