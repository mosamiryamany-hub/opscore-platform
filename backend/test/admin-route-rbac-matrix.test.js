'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');
const { spawn } = require('node:child_process');
const { DatabaseSync } = require('node:sqlite');
const { verifyAuditChain } = require('../src/audit');

async function freePort() {
  const server = net.createServer();
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const port = server.address().port;
  await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  return port;
}

async function waitForHealth(base, child) {
  const deadline = Date.now() + 20000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw new Error('ADMIN_RBAC_SERVER_EXITED');
    try {
      const response = await fetch(base + '/api/health', { signal: AbortSignal.timeout(1000) });
      if (response.ok) return;
    } catch (_) { /* wait for startup */ }
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  throw new Error('ADMIN_RBAC_SERVER_START_TIMEOUT');
}

function concretePath(route) {
  return String(route)
    .replace(/\{id\}/g, '00000000-0000-4000-8000-000000000000')
    .replace(/\{param\}/g, 'test')
    .replace(/\(\[A-Za-z0-9_-\]\+\)/g, 'test-conversation')
    .replace(/\(\\d\+\)/g, '1');
}

test('every source-inventoried admin route denies member sessions and chains each decision', { skip: process.env.OPSC_ADMIN_ROUTE_MATRIX_ISOLATED !== '1', timeout: 60000 }, async t => {
  const dbPath = path.join(os.tmpdir(), 'opscore-admin-route-matrix-' + crypto.randomUUID() + '.db');
  const port = await freePort();
  const base = 'http://127.0.0.1:' + port;
  const backendRoot = path.resolve(__dirname, '..');
  const inventoryPath = path.join(backendRoot, 'docs', 'API_INVENTORY.json');
  const inventory = JSON.parse(fs.readFileSync(inventoryPath, 'utf8'));
  const adminRoutes = (inventory.routes || [])
    .filter(route => String(route.scope || '').toLowerCase() === 'admin')
    .sort((a, b) => (a.method + ' ' + a.route).localeCompare(b.method + ' ' + b.route));

  assert.ok(adminRoutes.length >= 40, 'ADMIN_ROUTE_INVENTORY_INCOMPLETE');
  const unique = new Set(adminRoutes.map(route => route.method + ' ' + route.route));
  assert.equal(unique.size, adminRoutes.length, 'ADMIN_ROUTE_INVENTORY_DUPLICATE');

  const child = spawn(process.execPath, [path.join(backendRoot, 'src', 'server.js')], {
    env: {
      ...process.env,
      HOST: '127.0.0.1',
      PORT: String(port),
      SQLITE_PATH: dbPath,
      DATABASE_ENGINE: 'sqlite',
      NODE_ENV: 'development',
      OPSCORE_ENABLE_DEMO_RUNTIME: 'true',
      OPSC_WEBHOOK_ENCRYPTION_KEY: 'c'.repeat(32)
    },
    stdio: 'ignore'
  });

  try {
    await waitForHealth(base, child);
    const email = 'admin-matrix-' + crypto.randomUUID() + '@example.invalid';
    const password = 'Admin-matrix-strong-pass-2026';
    const bootstrap = await fetch(base + '/api/v1/auth/bootstrap', {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: base, 'sec-fetch-site': 'same-origin' },
      body: JSON.stringify({ orgName: 'Admin Route Matrix', email, password })
    });
    assert.equal(bootstrap.status, 201, 'ADMIN_MATRIX_BOOTSTRAP_FAILED');

    const demote = new DatabaseSync(dbPath);
    demote.prepare("UPDATE memberships SET role='member' WHERE user_id=(SELECT id FROM users WHERE email=?)").run(email);
    demote.close();

    const login = await fetch(base + '/api/v1/auth/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: base, 'sec-fetch-site': 'same-origin' },
      body: JSON.stringify({ email, password })
    });
    assert.equal(login.status, 200, 'ADMIN_MATRIX_MEMBER_LOGIN_FAILED');
    const cookieHeader = login.headers.get('set-cookie');
    assert.ok(cookieHeader, 'ADMIN_MATRIX_SESSION_COOKIE_MISSING');
    const cookie = cookieHeader.split(';')[0];

    const failures = [];
    for (const route of adminRoutes) {
      const method = String(route.method || '').toUpperCase();
      const target = concretePath(route.route);
      const headers = { cookie, origin: base, 'sec-fetch-site': 'same-origin', 'x-request-id': 'admin-matrix-' + crypto.randomUUID() };
      const options = { method, headers, signal: AbortSignal.timeout(5000) };
      if (['POST', 'PATCH', 'PUT'].includes(method)) {
        headers['content-type'] = 'application/json';
        headers['idempotency-key'] = 'admin-matrix-' + crypto.randomUUID();
        options.body = JSON.stringify(method === 'PATCH' ? { role: 'member' } : {});
      }
      const response = await fetch(base + target, options);
      const payload = await response.json().catch(() => ({}));
      if (response.status !== 403 || payload?.error?.code !== 'FORBIDDEN') {
        failures.push({
          route: method + ' ' + route.route,
          concretePath: target,
          status: response.status,
          code: payload?.error?.code || null
        });
      }
    }

    assert.deepEqual(failures, [], 'ADMIN_ROUTE_MEMBER_DENIAL_GAPS');

    const inspect = new DatabaseSync(dbPath);
    try {
      const organization = inspect.prepare(
        'SELECT organization_id FROM memberships WHERE user_id=(SELECT id FROM users WHERE email=?)'
      ).get(email);
      const decisions = inspect.prepare(
        "SELECT decision, reason_code, action, resource_type, resource_id FROM authorization_decisions WHERE action='api_scope:admin' AND resource_type='api' AND resource_id='admin'"
      ).all();
      assert.equal(decisions.length, adminRoutes.length, 'ADMIN_ROUTE_DECISION_COUNT_MISMATCH');
      assert.ok(decisions.every(row =>
        row.decision === 'deny' && row.reason_code === 'SESSION_ROLE_FORBIDDEN'
      ), 'ADMIN_ROUTE_DECISION_NOT_FAIL_CLOSED');

      const chain = verifyAuditChain(inspect, organization.organization_id);
      assert.equal(chain.valid, true, 'ADMIN_ROUTE_AUDIT_CHAIN_INVALID');
      const auditCount = inspect.prepare(
        "SELECT COUNT(*) AS count FROM audit_log WHERE action='authorization_decision'"
      ).get();
      assert.equal(auditCount.count, adminRoutes.length, 'ADMIN_ROUTE_AUDIT_EVENT_COUNT_MISMATCH');
    } finally {
      inspect.close();
    }

    process.stdout.write('ADMIN_ROUTE_RBAC_MATRIX=PASS routes=' + adminRoutes.length + ' decisions=' + adminRoutes.length + '\n');
  } finally {
    if (child.exitCode === null) {
      child.kill('SIGTERM');
      await new Promise(resolve => {
        const timeout = setTimeout(resolve, 2000);
        child.once('exit', () => { clearTimeout(timeout); resolve(); });
      });
    }
    for (const file of [dbPath, dbPath + '-shm', dbPath + '-wal']) {
      try { fs.unlinkSync(file); } catch (_) { /* already removed */ }
    }
  }
});
