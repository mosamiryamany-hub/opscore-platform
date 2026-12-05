'use strict';

/**
 * Live PostgreSQL regression: tenant GUC must not leak across pooled connections.
 * Requires OPSCORE_POOL_TEST_DATABASE_URL (or DATABASE_URL) pointing at a reachable PG.
 * Skips when unset — never fakes PASS without a real engine.
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');

const DATABASE_URL =
  process.env.OPSCORE_POOL_TEST_DATABASE_URL ||
  process.env.DATABASE_URL ||
  '';

const hasPg = Boolean(DATABASE_URL);

function hmacKeyEnv() {
  // 32-byte hex key for createSignedRlsSessionContext
  const key = crypto.randomBytes(32).toString('hex');
  process.env.OPSC_TENANT_CONTEXT_HMAC_KEY = key;
  process.env.OPSC_TENANT_CONTEXT_KEY_ID = 'pool-test-key';
  return key;
}

test('pool reuse: Tenant B never observes Tenant A GUC after release', async (t) => {
  if (!hasPg) {
    t.skip('OPSCORE_POOL_TEST_DATABASE_URL / DATABASE_URL not set — live PG required');
    return;
  }
  hmacKeyEnv();
  const { createPostgresPool, acquireTenantClient, releaseTenantClient } = require('../src/adapters/postgres');
  const pool = createPostgresPool({ connectionString: DATABASE_URL, max: 1 });
  try {
    const baselineClient = await pool.connect();
    let baselineApplicationName;
    try {
      const baseline = await baselineClient.query("SELECT current_setting('application_name') AS application_name");
      baselineApplicationName = baseline.rows[0].application_name;
    } finally {
      baselineClient.release();
    }

    const principalA = { userId: 'user-a', sessionId: 'sess-a' };
    const principalB = { userId: 'user-b', sessionId: 'sess-b' };

    const clientA = await acquireTenantClient(pool, 'tenant-aaa', principalA);
    // Poison an unrelated session setting as well as tenant GUCs. RESET ALL must
    // restore this connection's own baseline before the pool may reuse it.
    await clientA.query("SET application_name = 'opscore-pool-poison-probe'");
    const a1 = await clientA.query(
      "SELECT current_setting('app.tenant_id', true) AS tenant_id, current_setting('app.user_id', true) AS user_id"
    );
    assert.equal(a1.rows[0].tenant_id, 'tenant-aaa');
    assert.equal(a1.rows[0].user_id, 'user-a');
    const signed = await clientA.query(
      "SELECT current_setting('app.signed_context_payload', true) AS payload"
    );
    const claims = JSON.parse(signed.rows[0].payload);
    assert.equal(claims.binding_scope, 'transaction',
      'tenant assertions must be transaction-bound, never backend-session-bound');
    assert.match(String(claims.transaction_id || ''), /^[0-9]{1,20}$/,
      'tenant assertion must carry the active PostgreSQL transaction ID');
    assert.ok(Number.isSafeInteger(Number(claims.backend_pid)) && Number(claims.backend_pid) > 0,
      'tenant assertion must bind to the actual PostgreSQL backend PID');
    await releaseTenantClient(clientA);

    // max:1 forces the same backend connection to be reused for B.
    const clientB = await acquireTenantClient(pool, 'tenant-bbb', principalB);
    const b1 = await clientB.query(
      "SELECT current_setting('app.tenant_id', true) AS tenant_id, current_setting('app.user_id', true) AS user_id, current_setting('app.organization_id', true) AS organization_id, current_setting('application_name') AS application_name"
    );
    assert.equal(b1.rows[0].tenant_id, 'tenant-bbb');
    assert.equal(b1.rows[0].organization_id, 'tenant-bbb');
    assert.equal(b1.rows[0].user_id, 'user-b');
    assert.equal(b1.rows[0].application_name, baselineApplicationName,
      'RESET ALL must restore unrelated session settings before pool reuse');
    assert.notEqual(b1.rows[0].tenant_id, 'tenant-aaa');
    await releaseTenantClient(clientB);

    // After release, a naked checkout must not carry residual tenant GUC.
    const naked = await pool.connect();
    try {
      const residual = await naked.query(
        "SELECT NULLIF(current_setting('app.tenant_id', true), '') AS tenant_id"
      );
      assert.equal(residual.rows[0].tenant_id, null);
    } finally {
      naked.release();
    }
  } finally {
    await pool.end();
  }
});

test('exception path: failed handler still clears tenant GUC before pool return', async (t) => {
  if (!hasPg) {
    t.skip('OPSCORE_POOL_TEST_DATABASE_URL / DATABASE_URL not set — live PG required');
    return;
  }
  hmacKeyEnv();
  const { createPostgresPool, withTenantClient } = require('../src/adapters/postgres');
  const pool = createPostgresPool({ connectionString: DATABASE_URL, max: 1 });
  try {
    await assert.rejects(
      () =>
        withTenantClient(
          pool,
          'tenant-fail',
          async (client) => {
            await client.query('BEGIN');
            await client.query("SELECT set_config('app.tenant_id','tenant-fail',false)");
            throw new Error('SIMULATED_HANDLER_FAILURE');
          },
          { userId: 'user-f', sessionId: 'sess-f' }
        ),
      /SIMULATED_HANDLER_FAILURE/
    );

    const naked = await pool.connect();
    try {
      const residual = await naked.query(
        "SELECT NULLIF(current_setting('app.tenant_id', true), '') AS tenant_id, NULLIF(current_setting('app.organization_id', true), '') AS organization_id"
      );
      assert.equal(residual.rows[0].tenant_id, null);
      assert.equal(residual.rows[0].organization_id, null);
    } finally {
      naked.release();
    }
  } finally {
    await pool.end();
  }
});

test('rollback path: open transaction abort does not leave prior tenant readable', async (t) => {
  if (!hasPg) {
    t.skip('OPSCORE_POOL_TEST_DATABASE_URL / DATABASE_URL not set — live PG required');
    return;
  }
  hmacKeyEnv();
  const { createPostgresPool, acquireTenantClient, releaseTenantClient } = require('../src/adapters/postgres');
  const pool = createPostgresPool({ connectionString: DATABASE_URL, max: 1 });
  try {
    const client = await acquireTenantClient(pool, 'tenant-rb', { userId: 'u-rb', sessionId: 's-rb' });
    await client.query('BEGIN');
    await client.query('SELECT 1');
    await client.query('ROLLBACK');
    await releaseTenantClient(client);

    const next = await pool.connect();
    try {
      const residual = await next.query(
        "SELECT NULLIF(current_setting('app.tenant_id', true), '') AS tenant_id"
      );
      assert.equal(residual.rows[0].tenant_id, null);
    } finally {
      next.release();
    }
  } finally {
    await pool.end();
  }
});


test('process crash after signed tenant bind cannot return a poisoned backend to reuse', async (t) => {
  if (!hasPg) {
    t.skip('OPSCORE_POOL_TEST_DATABASE_URL / DATABASE_URL not set — live PG required');
    return;
  }

  const key = hmacKeyEnv();
  const { spawn } = require('node:child_process');
  const childSource = String.raw`
    'use strict';
    const { createPostgresPool, acquireTenantClient } = require('./src/adapters/postgres');
    const pool = createPostgresPool({
      connectionString: process.env.OPSCORE_POOL_TEST_DATABASE_URL,
      max: 1
    });
    const originalConnect = pool.connect.bind(pool);
    pool.connect = async (...args) => {
      const client = await originalConnect(...args);
      const query = client.query.bind(client);
      let backendPid = null;
      let announced = false;
      client.query = async (...queryArgs) => {
        const sql = typeof queryArgs[0] === 'string'
          ? queryArgs[0]
          : String(queryArgs[0] && queryArgs[0].text || '');
        const result = await query(...queryArgs);
        if (/pg_backend_pid\(\)/i.test(sql)) {
          backendPid = Number(result.rows && result.rows[0] && result.rows[0].backend_pid);
        }
        if (!announced && sql.includes("set_config('app.signed_context_payload'")) {
          announced = true;
          process.stdout.write(JSON.stringify({ event: 'context-bound', backendPid }) + '\n');
          setInterval(() => {}, 1000);
          await new Promise(() => {});
        }
        return result;
      };
      return client;
    };
    acquireTenantClient(pool, 'tenant-crash-bind', {
      userId: 'user-crash',
      sessionId: 'session-crash'
    }).catch(() => {});
  `;

  const child = spawn(process.execPath, ['-e', childSource], {
    cwd: process.cwd(),
    env: {
      PATH: process.env.PATH || '',
      NODE_ENV: process.env.NODE_ENV || 'test',
      OPSC_PG_SSL_MODE: process.env.OPSC_PG_SSL_MODE || 'disable',
      OPSCORE_POOL_TEST_DATABASE_URL: DATABASE_URL,
      OPSC_TENANT_CONTEXT_HMAC_KEY: key,
      OPSC_TENANT_CONTEXT_KEY_ID: 'crash-mid-bind-test'
    },
    stdio: ['ignore', 'pipe', 'ignore']
  });

  let killed = false;
  try {
    const bound = await new Promise((resolve, reject) => {
      let buffer = '';
      let settled = false;
      const timer = setTimeout(() => {
        if (!settled) {
          settled = true;
          reject(new Error('CRASH_BIND_CHILD_DID_NOT_REACH_BOUNDARY'));
        }
      }, 15000);
      child.stdout.on('data', chunk => {
        buffer += chunk.toString('utf8');
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';
        for (const line of lines) {
          if (!line.trim()) continue;
          let event;
          try { event = JSON.parse(line); } catch { continue; }
          if (!settled && event.event === 'context-bound') {
            settled = true;
            clearTimeout(timer);
            resolve(event);
          }
        }
      });
      child.once('error', () => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          reject(new Error('CRASH_BIND_CHILD_START_FAILED'));
        }
      });
      child.once('exit', () => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          reject(new Error('CRASH_BIND_CHILD_EXITED_BEFORE_CONTEXT_BOUND'));
        }
      });
    });

    assert.ok(Number.isSafeInteger(bound.backendPid) && bound.backendPid > 0,
      'child must report the real PostgreSQL backend PID after signed context bind');

    const childExit = new Promise(resolve => child.once('exit', (code, signal) => resolve({ code, signal })));
    child.kill('SIGKILL');
    killed = true;
    const exitResult = await childExit;
    assert.equal(exitResult.signal, 'SIGKILL', 'the bind child must be terminated by an uncatchable process kill');

    const { createPostgresPool } = require('../src/adapters/postgres');
    const pool = createPostgresPool({ connectionString: DATABASE_URL, max: 1 });
    try {
      let childBackendStillOpen = true;
      for (let attempt = 0; attempt < 40; attempt += 1) {
        const activity = await pool.query(
          'SELECT EXISTS (SELECT 1 FROM pg_catalog.pg_stat_activity WHERE pid = $1) AS connected',
          [bound.backendPid]
        );
        childBackendStillOpen = activity.rows[0].connected;
        if (!childBackendStillOpen) break;
        await new Promise(resolve => setTimeout(resolve, 50));
      }
      assert.equal(childBackendStillOpen, false,
        'PostgreSQL must terminate the crashed client backend before any reuse');

      const result = await pool.query(`
        SELECT pg_backend_pid() AS backend_pid,
               NULLIF(current_setting('app.tenant_id', true), '') AS tenant_id,
               NULLIF(current_setting('app.organization_id', true), '') AS organization_id,
               NULLIF(current_setting('app.user_id', true), '') AS user_id,
               NULLIF(current_setting('app.access_mode', true), '') AS access_mode,
               NULLIF(current_setting('app.signed_context_payload', true), '') AS signed_payload,
               NULLIF(current_setting('app.signed_context_signature', true), '') AS signed_signature,
               NULLIF(current_setting('app.signed_context_request_id', true), '') AS request_id
      `);
      assert.notEqual(Number(result.rows[0].backend_pid), bound.backendPid,
        'a SIGKILLed client backend must not be reused by a new pool connection');
      for (const field of [
        'tenant_id', 'organization_id', 'user_id', 'access_mode',
        'signed_payload', 'signed_signature', 'request_id'
      ]) {
        assert.equal(result.rows[0][field], null, field + ' must be absent on the fresh backend');
      }
    } finally {
      await pool.end();
    }
  } finally {
    if (!killed && child.exitCode === null && child.signalCode === null) {
      const childExit = new Promise(resolve => child.once('exit', resolve));
      child.kill('SIGKILL');
      await childExit;
    }
  }
});
