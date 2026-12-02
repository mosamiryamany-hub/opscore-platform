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
    const principalA = { userId: 'user-a', sessionId: 'sess-a' };
    const principalB = { userId: 'user-b', sessionId: 'sess-b' };

    const clientA = await acquireTenantClient(pool, 'tenant-aaa', principalA);
    const a1 = await clientA.query(
      "SELECT current_setting('app.tenant_id', true) AS tenant_id, current_setting('app.user_id', true) AS user_id"
    );
    assert.equal(a1.rows[0].tenant_id, 'tenant-aaa');
    assert.equal(a1.rows[0].user_id, 'user-a');
    await releaseTenantClient(clientA);

    // max:1 forces the same backend connection to be reused for B.
    const clientB = await acquireTenantClient(pool, 'tenant-bbb', principalB);
    const b1 = await clientB.query(
      "SELECT current_setting('app.tenant_id', true) AS tenant_id, current_setting('app.user_id', true) AS user_id, current_setting('app.organization_id', true) AS organization_id"
    );
    assert.equal(b1.rows[0].tenant_id, 'tenant-bbb');
    assert.equal(b1.rows[0].organization_id, 'tenant-bbb');
    assert.equal(b1.rows[0].user_id, 'user-b');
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
