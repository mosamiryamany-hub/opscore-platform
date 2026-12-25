'use strict';
// Password-login throttle behavior contract using an isolated SQLite test server.
// The real PostgreSQL 18 migration ledger, table, forced-RLS policy and runtime grants
// are independently verified by tests/self-hosted-local-acceptance.sh.
// Scope guard: no OTP or signed-context files are touched here.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { DatabaseSync } = require('node:sqlite');

function waitForServer(child) {
  return new Promise((resolve, reject) => {
    let buf = '';
    const onData = d => { buf += d.toString(); const m = buf.match(/OpsCore Starter: http:\/\/[^:]+:(\d+)/); if (m) { cleanup(); resolve(Number(m[1])); } };
    const onErr = e => { cleanup(); reject(e); };
    const onExit = code => { cleanup(); reject(new Error('server exited ' + code + ': ' + buf)); };
    const cleanup = () => { child.stdout.off('data', onData); child.off('error', onErr); child.off('exit', onExit); };
    child.stdout.on('data', onData); child.once('error', onErr); child.once('exit', onExit);
  });
}
function cookieFrom(sc) { return String(sc || '').split(';')[0]; }
function startServer(dir) {
  const db = path.join(dir, 'auth.sqlite');
  const port = 33000 + Math.floor(Math.random() * 20000);
  const child = spawn(process.execPath, ['src/server.js'], {
    cwd: path.resolve(__dirname, '..'),
    env: { ...process.env, NODE_ENV: 'test', PORT: String(port), HOST: '127.0.0.1', SQLITE_PATH: db, OPSC_REPOSITORY_PATH: path.join(dir, 'files') },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  return { child, db, port };
}
async function stopServer(child) {
  if (!child || child.exitCode !== null) return;
  await new Promise(resolve => {
    const t = setTimeout(() => { try { child.kill('SIGKILL'); } catch (_) {} resolve(); }, 3000);
    child.once('exit', () => { clearTimeout(t); resolve(); });
    try { child.kill('SIGTERM'); } catch (_) { resolve(); }
  });
}

test('password login happy path: 200 + __Host-opscore_session cookie + protected GET 200', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'opscore-pwlogin-ok-'));
  const { child, port } = startServer(dir);
  try {
    await waitForServer(child);
    const base = 'http://127.0.0.1:' + port;
    const req = async (p, opts = {}) => {
      const r = await fetch(base + p, { ...opts, headers: { origin: base, ...(opts.body ? { 'content-type': 'application/json' } : {}), ...(opts.headers || {}) } });
      const data = await r.json().catch(() => null);
      return { r, data };
    };
    let x = await req('/api/v1/auth/bootstrap', { method: 'POST', body: JSON.stringify({ orgName: 'Login E2E', email: 'owner@example.com', password: 'Strong-pass-2026' }) });
    assert.equal(x.r.status, 201);
    x = await req('/api/v1/auth/login', { method: 'POST', body: JSON.stringify({ email: 'owner@example.com', password: 'Strong-pass-2026' }) });
    assert.equal(x.r.status, 200);
    const cookie = cookieFrom(x.r.headers.get('set-cookie'));
    assert.match(cookie, /^__Host-opscore_session=/);
    x = await req('/api/v1/customers', { headers: { cookie } });
    assert.equal(x.r.status, 200);
  } finally { await stopServer(child); }
});

test('wrong password: 401 INVALID_CREDENTIALS and login_throttle attempts increments', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'opscore-pwlogin-bad-'));
  const { child, port, db } = startServer(dir);
  try {
    await waitForServer(child);
    const base = 'http://127.0.0.1:' + port;
    const req = async (p, opts = {}) => {
      const r = await fetch(base + p, { ...opts, headers: { origin: base, ...(opts.body ? { 'content-type': 'application/json' } : {}), ...(opts.headers || {}) } });
      const data = await r.json().catch(() => null);
      return { r, data };
    };
    let x = await req('/api/v1/auth/bootstrap', { method: 'POST', body: JSON.stringify({ orgName: 'Login E2E Bad', email: 'owner@example.com', password: 'Strong-pass-2026' }) });
    assert.equal(x.r.status, 201);
    for (let i = 0; i < 2; i++) {
      x = await req('/api/v1/auth/login', { method: 'POST', body: JSON.stringify({ email: 'owner@example.com', password: 'wrong-pass-000' }) });
      assert.equal(x.r.status, 401);
      assert.equal(x.data && x.data.error && x.data.error.code, 'INVALID_CREDENTIALS');
    }
  } finally { await stopServer(child); }
  const row = new DatabaseSync(db).prepare('SELECT COUNT(*) AS n, COALESCE(SUM(attempts),0) AS s FROM login_throttle').get();
  assert.ok(row.n >= 1, 'a throttle row must exist after failed logins');
  assert.ok(row.s >= 2, 'attempts must accumulate per failed login');
});

test('login_throttle missing: closed explicit failure, never a silent success', () => {
  const { openDb } = require('../src/db');
  const StoreMod = require('../src/store');
  const Store = StoreMod.Store || StoreMod.default || StoreMod;
  const db = openDb(':memory:');
  const store = new Store(db, { storageProvider: 'local', sessionSecret: 's'.repeat(32), authSecret: 'a'.repeat(32) });
  store.bootstrap({ orgName: 'Org T', email: 't@example.test', password: 'Strong-pass-2026' });
  db.exec('DROP TABLE login_throttle');
  assert.throws(() => store.login('t@example.test', 'Strong-pass-2026'), /login_throttle|no such table/i);
});

test('source contract: login gates on throttle before password verification and membership errors stay closed', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'src', 'store.js'), 'utf8');
  const start = src.indexOf('  login(rawEmail, password, requestedOrganizationId');
  assert.ok(start >= 0, 'login() must exist');
  const seg = src.slice(start, start + 3500);
  const iThrottle = seg.indexOf('this._checkLoginThrottle');
  const iVerify = seg.indexOf('verifyPassword');
  assert.ok(iThrottle >= 0, 'login must consult login_throttle');
  assert.ok(iVerify > iThrottle, 'throttle check must precede password verification');
  assert.match(seg, /NO_ORGANIZATION/);
  assert.match(seg, /MULTIPLE_ORGANIZATIONS/);
  assert.match(seg, /ORGANIZATION_ACCESS_FORBIDDEN/);
});
