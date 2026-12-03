'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');

/**
 * Live RLS isolation against a non-superuser, NOBYPASSRLS role.
 * OPSCORE_POOL_TEST_DATABASE_URL — runtime role connection (must NOT be superuser).
 * OPSCORE_POOL_TEST_ADMIN_DATABASE_URL — optional admin for DDL (defaults to runtime URL).
 */

const RUNTIME_URL =
  process.env.OPSCORE_POOL_TEST_DATABASE_URL ||
  process.env.DATABASE_URL ||
  '';
const ADMIN_URL =
  process.env.OPSCORE_POOL_TEST_ADMIN_DATABASE_URL || RUNTIME_URL;

test('RLS live: Tenant A rows invisible to Tenant B on reused pool connection', async (t) => {
  if (!RUNTIME_URL) {
    t.skip('OPSCORE_POOL_TEST_DATABASE_URL / DATABASE_URL not set — live PG required');
    return;
  }

  const key = crypto.randomBytes(32).toString('hex');
  process.env.OPSC_TENANT_CONTEXT_HMAC_KEY = key;
  process.env.OPSC_TENANT_CONTEXT_KEY_ID = 'rls-live-key';

  const { createPostgresPool, acquireTenantClient, releaseTenantClient } = require('../src/adapters/postgres');
  const adminPool = createPostgresPool({ connectionString: ADMIN_URL, max: 2 });
  const admin = await adminPool.connect();
  try {
    const who = await admin.query('SELECT current_user, rolsuper, rolbypassrls FROM pg_roles WHERE rolname = current_user');
    if (who.rows[0]?.rolsuper || who.rows[0]?.rolbypassrls) {
      // DDL may be superuser; runtime pool below must not be.
    }
    await admin.query('DROP TABLE IF EXISTS opsc_pool_isolation_probe');
    await admin.query(
      'CREATE TABLE opsc_pool_isolation_probe (id text PRIMARY KEY, organization_id text NOT NULL, payload text NOT NULL)'
    );
    await admin.query('ALTER TABLE opsc_pool_isolation_probe ENABLE ROW LEVEL SECURITY');
    await admin.query('ALTER TABLE opsc_pool_isolation_probe FORCE ROW LEVEL SECURITY');
    await admin.query('DROP POLICY IF EXISTS opsc_pool_isolation_tenant ON opsc_pool_isolation_probe');
    await admin.query(`
      CREATE POLICY opsc_pool_isolation_tenant ON opsc_pool_isolation_probe
      USING (organization_id = current_setting('app.tenant_id', true))
      WITH CHECK (organization_id = current_setting('app.tenant_id', true))
    `);
    // Ensure runtime role can DML (ignore if same role / already granted).
    try {
      await admin.query('GRANT SELECT, INSERT, UPDATE, DELETE ON opsc_pool_isolation_probe TO opscore_runtime');
    } catch (_) {
      /* role may not exist in buyer envs — runtime URL user must already own grants */
    }
  } finally {
    admin.release();
    await adminPool.end();
  }

  const pool = createPostgresPool({ connectionString: RUNTIME_URL, max: 1 });
  const runtimeWho = await pool.query(
    "SELECT current_user AS user, rolsuper, rolbypassrls FROM pg_roles WHERE rolname = current_user"
  );
  assert.equal(runtimeWho.rows[0].rolsuper, false, 'runtime role must not be superuser');
  assert.equal(runtimeWho.rows[0].rolbypassrls, false, 'runtime role must not BYPASSRLS');

  try {
    const a = await acquireTenantClient(pool, 'org-alpha', { userId: 'ua', sessionId: 'sa' });
    await a.query(
      "INSERT INTO opsc_pool_isolation_probe(id, organization_id, payload) VALUES ('1','org-alpha','secret-a')"
    );
    const aRows = await a.query('SELECT payload FROM opsc_pool_isolation_probe');
    assert.equal(aRows.rowCount, 1);
    assert.equal(aRows.rows[0].payload, 'secret-a');
    await releaseTenantClient(a);

    const b = await acquireTenantClient(pool, 'org-beta', { userId: 'ub', sessionId: 'sb' });
    const bRows = await b.query('SELECT payload FROM opsc_pool_isolation_probe');
    assert.equal(bRows.rowCount, 0, 'Tenant B must not see Tenant A rows');
    await b.query(
      "INSERT INTO opsc_pool_isolation_probe(id, organization_id, payload) VALUES ('2','org-beta','secret-b')"
    );
    const bOwn = await b.query('SELECT payload FROM opsc_pool_isolation_probe ORDER BY id');
    assert.equal(bOwn.rowCount, 1);
    assert.equal(bOwn.rows[0].payload, 'secret-b');
    await releaseTenantClient(b);

    const a2 = await acquireTenantClient(pool, 'org-alpha', { userId: 'ua2', sessionId: 'sa2' });
    await assert.rejects(
      () =>
        a2.query(
          "INSERT INTO opsc_pool_isolation_probe(id, organization_id, payload) VALUES ('3','org-beta','evil')"
        ),
      /row-level security|policy|violates/i
    );
    await releaseTenantClient(a2);
  } finally {
    const cleanupPool = createPostgresPool({ connectionString: ADMIN_URL, max: 1 });
    const cleanup = await cleanupPool.connect();
    try {
      await cleanup.query('DROP TABLE IF EXISTS opsc_pool_isolation_probe');
    } finally {
      cleanup.release();
      await cleanupPool.end();
      await pool.end();
    }
  }
});
