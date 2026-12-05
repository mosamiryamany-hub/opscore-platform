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
  process.env.OPSCORE_POOL_TEST_ADMIN_DATABASE_URL ||
  process.env.OPSC_PG_ACCEPTANCE_CLEANUP_URL ||
  RUNTIME_URL;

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


test('RLS live: attachment legal holds enforce the signed tenant boundary on the real table', async (t) => {
  if (!RUNTIME_URL) {
    t.skip('OPSCORE_POOL_TEST_DATABASE_URL / DATABASE_URL not set — live PG required');
    return;
  }
  if (!process.env.OPSCORE_POOL_TEST_ADMIN_DATABASE_URL && !process.env.OPSC_PG_ACCEPTANCE_CLEANUP_URL) {
    t.skip('A dedicated RLS-bypass fixture admin URL is required to create organization FK fixtures');
    return;
  }

  process.env.OPSC_TENANT_CONTEXT_HMAC_KEY = crypto.randomBytes(32).toString('hex');
  process.env.OPSC_TENANT_CONTEXT_KEY_ID = 'legal-hold-rls-live';

  const { createPostgresPool, acquireTenantClient, releaseTenantClient } = require('../src/adapters/postgres');
  const pool = createPostgresPool({ connectionString: RUNTIME_URL, max: 1 });
  const adminPool = createPostgresPool({ connectionString: ADMIN_URL, max: 1 });
  const suffix = crypto.randomUUID().replace(/-/g, '');
  const orgA = `opsc_legal_a_${suffix}`;
  const orgB = `opsc_legal_b_${suffix}`;
  const holdA = `opsc_hold_a_${suffix}`;
  const holdB = `opsc_hold_b_${suffix}`;
  const now = new Date().toISOString();

  async function withTenant(organizationId, userId, sessionId, fn) {
    const client = await acquireTenantClient(pool, organizationId, { userId, sessionId });
    try {
      return await fn(client);
    } finally {
      await releaseTenantClient(client);
    }
  }

  let originalError = null;
  try {
    const adminWho = await adminPool.query(
      'SELECT current_user AS user, rolsuper, rolbypassrls FROM pg_roles WHERE rolname = current_user'
    );
    if (!adminWho.rows[0]?.rolsuper && !adminWho.rows[0]?.rolbypassrls) {
      t.skip('Fixture admin role must be superuser or BYPASSRLS; tenant runtime remains non-bypass');
      return;
    }

    await adminPool.query(
      'INSERT INTO public.organizations (id, name, created_at) VALUES ($1, $2, $3), ($4, $5, $6)',
      [orgA, 'Legal Hold Tenant A', now, orgB, 'Legal Hold Tenant B', now]
    );

    const runtimeWho = await pool.query(
      'SELECT current_user AS user, rolsuper, rolbypassrls FROM pg_roles WHERE rolname = current_user'
    );
    assert.equal(runtimeWho.rows[0]?.rolsuper, false, 'runtime role must not be superuser');
    assert.equal(runtimeWho.rows[0]?.rolbypassrls, false, 'runtime role must not BYPASSRLS');

    const flags = await pool.query(
      `SELECT c.relrowsecurity, c.relforcerowsecurity
         FROM pg_catalog.pg_class c
         JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'public' AND c.relname = 'attachment_legal_holds'`
    );
    assert.equal(flags.rowCount, 1, 'attachment_legal_holds must exist after migrations');
    assert.equal(flags.rows[0].relrowsecurity, true, 'RLS must be enabled on attachment_legal_holds');
    assert.equal(flags.rows[0].relforcerowsecurity, true, 'RLS must be forced on attachment_legal_holds');

    await withTenant(orgA, 'user_legal_a', 'session_legal_a', async client => {
      const signedTenant = await client.query('SELECT public.opscore_current_tenant() AS tenant_id');
      assert.equal(signedTenant.rows[0].tenant_id, orgA, 'tenant accessor must resolve the signed Tenant A context');
      await client.query(
        'INSERT INTO public.attachment_legal_holds (attachment_id, organization_id, held, reason, created_by, created_at) VALUES ($1, $2, 1, $3, $4, $5)',
        [holdA, orgA, 'tenant-a-hold', 'user_legal_a', now]
      );
      const own = await client.query(
        'SELECT attachment_id FROM public.attachment_legal_holds WHERE attachment_id = $1',
        [holdA]
      );
      assert.equal(own.rowCount, 1, 'Tenant A must read its own legal hold');
    });

    await withTenant(orgB, 'user_legal_b', 'session_legal_b', async client => {
      const signedTenant = await client.query('SELECT public.opscore_current_tenant() AS tenant_id');
      assert.equal(signedTenant.rows[0].tenant_id, orgB, 'tenant accessor must resolve the signed Tenant B context');
      const hidden = await client.query(
        'SELECT attachment_id FROM public.attachment_legal_holds WHERE attachment_id = $1',
        [holdA]
      );
      assert.equal(hidden.rowCount, 0, 'Tenant B must not read Tenant A legal holds');

      const update = await client.query(
        'UPDATE public.attachment_legal_holds SET held = 0 WHERE attachment_id = $1',
        [holdA]
      );
      assert.equal(update.rowCount, 0, 'Tenant B must not update Tenant A legal holds');

      await assert.rejects(
        () => client.query(
          'INSERT INTO public.attachment_legal_holds (attachment_id, organization_id, held, reason, created_by, created_at) VALUES ($1, $2, 1, $3, $4, $5)',
          [`opsc_hold_cross_${suffix}`, orgA, 'cross-tenant-forgery', 'user_legal_b', now]
        ),
        /row-level security|policy|violates/i,
        'Tenant B must not create a legal hold owned by Tenant A'
      );

      await client.query(
        'INSERT INTO public.attachment_legal_holds (attachment_id, organization_id, held, reason, created_by, created_at) VALUES ($1, $2, 1, $3, $4, $5)',
        [holdB, orgB, 'tenant-b-hold', 'user_legal_b', now]
      );
      const own = await client.query(
        'SELECT attachment_id FROM public.attachment_legal_holds WHERE attachment_id = $1',
        [holdB]
      );
      assert.equal(own.rowCount, 1, 'Tenant B must read its own legal hold');
    });

    await withTenant(orgA, 'user_legal_a2', 'session_legal_a2', async client => {
      const hiddenB = await client.query(
        'SELECT attachment_id FROM public.attachment_legal_holds WHERE attachment_id = $1',
        [holdB]
      );
      assert.equal(hiddenB.rowCount, 0, 'Tenant A must not read Tenant B legal holds');
    });
  } catch (error) {
    originalError = error;
    throw error;
  } finally {
    try {
      await adminPool.query(
        'DELETE FROM public.attachment_legal_holds WHERE attachment_id = ANY($1::text[])',
        [[holdA, holdB, `opsc_hold_cross_${suffix}`]]
      );
      await adminPool.query(
        'DELETE FROM public.organizations WHERE id = ANY($1::text[])',
        [[orgA, orgB]]
      );
    } catch (cleanupError) {
      if (!originalError) throw cleanupError;
    } finally {
      await adminPool.end();
      await pool.end();
    }
  }
});
