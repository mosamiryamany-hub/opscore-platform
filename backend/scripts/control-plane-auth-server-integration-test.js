'use strict';

const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');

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
      OPSC_RELEASE_VERIFICATION_ROOT: dir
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
    const configResponse = await fetch(baseUrl + '/api/v1/auth/oidc/config', {
      headers: { accept: 'application/json' }
    });
    assert.equal(configResponse.status, 200, mode + ': auth config endpoint is served by the real backend');
    const config = await configResponse.json();

    const loginResponse = await fetch(baseUrl + '/api/v1/auth/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({
        email: 'nonexistent-auth-fixture@example.test',
        password: 'fixture-invalid-password',
        organizationId: 'nonexistent-auth-fixture'
      })
    });
    const login = await loginResponse.json();

    if (mode === 'local') {
      assert.deepEqual(config, { enabled: false, reason: 'AUTH_MODE_OIDC_REQUIRED' });
      assert.equal(loginResponse.status, 401, 'local mode reaches the backend credential verifier and rejects the unknown fixture identity');
      assert.notEqual(login?.error?.code, 'OIDC_LOCAL_LOGIN_FORBIDDEN');
      return {
        mode,
        config: 'AUTH_MODE_OIDC_REQUIRED',
        login: 'REAL_BACKEND_REACHED_LOCAL_CREDENTIAL_VERIFIER; INVALID FIXTURE CREDENTIALS REJECTED',
        status: loginResponse.status
      };
    }

    assert.notEqual(config.reason, 'AUTH_MODE_OIDC_REQUIRED', 'OIDC mode must never advertise local-password mode');
    assert.equal(loginResponse.status, 403, 'OIDC mode blocks local password login at the server boundary');
    assert.equal(login?.error?.code, 'OIDC_LOCAL_LOGIN_FORBIDDEN');
    return {
      mode,
      config: config.reason || (config.enabled ? 'OIDC_ENABLED' : 'OIDC_DISABLED_FAIL_CLOSED'),
      login: 'OIDC_LOCAL_LOGIN_FORBIDDEN',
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
