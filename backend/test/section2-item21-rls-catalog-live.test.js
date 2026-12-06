'use strict';
/**
 * Item 21 — every application table enforces RLS with FORCE ROW LEVEL SECURITY.
 * Extension-owned relations (PostGIS spatial_ref_sys) sit outside the application
 * ownership boundary. They are not allowlisted by name: the gate excludes them by
 * pg_depend extension membership and then asserts that no application role holds
 * INSERT/UPDATE/DELETE on them, so the exclusion carries its own evidence.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const D = process.env.OPSCORE_POOL_TEST_DATABASE_URL || process.env.DATABASE_URL || '';
const ROLES = ['opscore_runtime', 'opscore_app', 'opscore_worker'];
const EXT_OWNED = `EXISTS (SELECT 1 FROM pg_depend d WHERE d.objid = c.oid
  AND d.classid = 'pg_class'::regclass AND d.deptype = 'e')`;
const SCOPE = `c.relkind='r' AND n.nspname NOT IN ('pg_catalog','information_schema')`;

test('item21: RLS + FORCE RLS on every application table', async (t) => {
  if (!D) {
    if (process.env.OPSCORE_REQUIRE_LIVE_DB === '1') {
      assert.fail('OPSCORE_REQUIRE_LIVE_DB=1 requires OPSCORE_POOL_TEST_DATABASE_URL: item21 must not be skipped');
    }
    t.skip('live PG required (no database URL; local run only)');
    return;
  }
  const { Client } = require('pg'); const c = new Client({ connectionString: D }); await c.connect();
  try {
    const q = await c.query(`SELECT n.nspname||'.'||c.relname fq, c.relrowsecurity rls, c.relforcerowsecurity force
      FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
      WHERE ${SCOPE} AND NOT ${EXT_OWNED}`);
    assert.ok(q.rows.length > 50, `catalog too small (${q.rows.length})`);
    assert.deepEqual(q.rows.filter(r => !r.rls).map(r => r.fq), [], 'application tables without RLS');
    assert.deepEqual(q.rows.filter(r => !r.force).map(r => r.fq), [], 'application tables without FORCE RLS');
    const np = await c.query(`SELECT n.nspname||'.'||c.relname fq FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
      WHERE ${SCOPE} AND c.relrowsecurity AND NOT ${EXT_OWNED}
        AND NOT EXISTS (SELECT 1 FROM pg_policy p WHERE p.polrelid=c.oid)`);
    assert.deepEqual(np.rows.map(r => r.fq), [], 'RLS enabled without a policy');
    const ext = await c.query(`SELECT n.nspname||'.'||c.relname fq FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
      WHERE ${SCOPE} AND ${EXT_OWNED}`);
    const violations = [];
    for (const rel of ext.rows.map(r => r.fq)) {
      for (const role of ROLES) {
        const p = (await c.query(`SELECT has_table_privilege($1,$2,'INSERT') i,
          has_table_privilege($1,$2,'UPDATE') u, has_table_privilege($1,$2,'DELETE') d`, [role, rel])).rows[0];
        if (p.i || p.u || p.d) violations.push(`${role} holds write privilege on extension relation ${rel}`);
      }
    }
    assert.deepEqual(violations, [], 'application role can write an extension-owned relation');
    console.log(`item21: ${q.rows.length} application tables forced RLS, ${ext.rows.length} extension relations without app write privilege`);
  } finally { await c.end(); }
});
