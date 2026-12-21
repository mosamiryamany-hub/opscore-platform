'use strict';
/**
 * Item 21 — every application table enforces RLS with FORCE ROW LEVEL SECURITY.
 *
 * Boundaries carry their own evidence instead of a name allowlist:
 *  - Extension-owned relations are excluded by pg_depend extension membership, and no
 *    application role may hold INSERT/UPDATE/DELETE on them.
 *  - A table without RLS is acceptable only when no tenant-serving role holds any privilege
 *    on it (a key vault the runtime cannot read); otherwise it is a violation.
 *  - RLS enabled with no policy denies every non-owner by definition, so it is not a violation.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const D = process.env.OPSCORE_POOL_TEST_DATABASE_URL || process.env.DATABASE_URL || '';
const RUNTIME_ROLES = ['opscore_runtime', 'opscore_app', 'opscore_worker'];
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
    const present = (await c.query('SELECT rolname FROM pg_roles WHERE rolname = ANY($1)',[RUNTIME_ROLES])).rows.map(r => r.rolname);
    assert.ok(present.includes('opscore_runtime'), 'opscore_runtime must exist: the tenant boundary cannot be evaluated');
    const q = await c.query(`SELECT n.nspname||'.'||c.relname fq, c.relrowsecurity rls, c.relforcerowsecurity force
      FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
      WHERE ${SCOPE} AND NOT ${EXT_OWNED}`);
    assert.ok(q.rows.length > 50, `catalog too small (${q.rows.length})`);
    assert.deepEqual(q.rows.filter(r => r.rls && !r.force).map(r => r.fq), [], 'application tables with RLS but without FORCE RLS');
    const violations = [];
    for (const row of q.rows.filter(r => !r.rls)) {
      for (const role of present) {
        const p = (await c.query(`SELECT has_table_privilege($1,$2,'SELECT') s, has_table_privilege($1,$2,'INSERT') i,
          has_table_privilege($1,$2,'UPDATE') u, has_table_privilege($1,$2,'DELETE') d`, [role, row.fq])).rows[0];
        if (p.s || p.i || p.u || p.d) violations.push(`${row.fq} has no RLS but ${role} holds a privilege on it`);
      }
    }
    assert.deepEqual(violations, [], 'table without RLS reachable by an application role');
    // Owner-login approvals are control-plane data: runtime roles may invoke only
    // the reviewed SECURITY DEFINER API, never read or mutate the backing table.
    const approvalFunctions = [
      'opscore_owner_approval_create', 'opscore_owner_approval_get',
      'opscore_owner_approval_expire', 'opscore_owner_approval_decide',
      'opscore_owner_approval_consume', 'opscore_owner_approval_fingerprint',
      'opscore_owner_approval_restore', 'opscore_owner_approval_expire_sweep'
    ];
    const approvalApi = await c.query(`SELECT p.proname, p.prosecdef,
        pg_get_userbyid(p.proowner) AS owner_name,
        COALESCE(p.proconfig, ARRAY[]::text[]) AS config,
        has_function_privilege('opscore_runtime', p.oid, 'EXECUTE') AS runtime_execute,
        EXISTS (SELECT 1 FROM aclexplode(COALESCE(p.proacl, acldefault('f',p.proowner))) a
          WHERE a.grantee=0 AND a.privilege_type='EXECUTE') AS public_execute
      FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
      WHERE n.nspname='public' AND p.proname = ANY($1)`, [approvalFunctions]);
    assert.deepEqual(approvalApi.rows.map(r => r.proname).sort(), [...approvalFunctions].sort(),
      'owner-approval SECURITY DEFINER API is incomplete');
    for (const fn of approvalApi.rows) {
      assert.equal(fn.prosecdef, true, `${fn.proname} must be SECURITY DEFINER`);
      assert.equal(fn.owner_name, 'opscore_auth_definer', `${fn.proname} must use the non-login BYPASSRLS definer`);
      assert.ok(fn.config.includes('search_path=pg_catalog, public, pg_temp'),
        `${fn.proname} must pin its search_path`);
      assert.equal(fn.runtime_execute, true, `${fn.proname} must be executable by opscore_runtime`);
      assert.equal(fn.public_execute, false, `${fn.proname} must not be executable by PUBLIC`);
    }
    const ext = await c.query(`SELECT n.nspname||'.'||c.relname fq FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
      WHERE ${SCOPE} AND ${EXT_OWNED}`);
    const extViolations = [];
    for (const rel of ext.rows.map(r => r.fq)) {
      for (const role of present) {
        const p = (await c.query(`SELECT has_table_privilege($1,$2,'INSERT') i, has_table_privilege($1,$2,'UPDATE') u,
          has_table_privilege($1,$2,'DELETE') d`, [role, rel])).rows[0];
        if (p.i || p.u || p.d) extViolations.push(`${role} holds write privilege on extension relation ${rel}`);
      }
    }
    assert.deepEqual(extViolations, [], 'application role can write an extension-owned relation');
    const vaults = q.rows.filter(r => !r.rls).map(r => r.fq);
    console.log(`item21: ${q.rows.length} application tables (${q.rows.filter(r => r.rls).length} with RLS+FORCE), ${vaults.length} without RLS and unreachable by ${present.join('/')}${vaults.length ? ': ' + vaults.join(',') : ''}, ${ext.rows.length} extension relations read-only`);
  } finally { await c.end(); }
});
