'use strict';
/**
 * Item 26 — no application-owned function is executable by PUBLIC.
 * PostGIS is not granted a blanket exception: the PUBLIC-execute rule is scoped to
 * the application ownership boundary (pg_depend extension membership), SECURITY
 * DEFINER functions are forbidden from PUBLIC reach in every non-system schema, the
 * remaining extension surface is printed as evidence, and the gate fails when it
 * inspects zero application functions because a vacuous pass is not a pass.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const D = process.env.OPSCORE_POOL_TEST_DATABASE_URL || process.env.DATABASE_URL || '';
const PUB = `(p.proacl IS NULL OR EXISTS (SELECT 1 FROM aclexplode(p.proacl) a
  WHERE a.grantee = 0 AND a.privilege_type = 'EXECUTE'))`;
const EXT_OWNED = `EXISTS (SELECT 1 FROM pg_depend d WHERE d.objid = p.oid
  AND d.classid = 'pg_proc'::regclass AND d.deptype = 'e')`;
const SCOPE = `n.nspname NOT IN ('pg_catalog','information_schema')`;

test('item26: PUBLIC holds no EXECUTE on any application-owned function', async (t) => {
  if (!D) {
    if (process.env.OPSCORE_REQUIRE_LIVE_DB === '1') {
      assert.fail('OPSCORE_REQUIRE_LIVE_DB=1 requires OPSCORE_POOL_TEST_DATABASE_URL: item26 must not be skipped');
    }
    t.skip('live PG required (no database URL; local run only)');
    return;
  }
  const { Client } = require('pg'); const c = new Client({ connectionString: D }); await c.connect();
  try {
    const app = await c.query(`SELECT p.oid::regprocedure::text f FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
      WHERE ${SCOPE} AND NOT ${EXT_OWNED} AND ${PUB}`);
    assert.deepEqual(app.rows.map(x => x.f), [], 'application functions still executable by PUBLIC');
    const sec = await c.query(`SELECT p.oid::regprocedure::text f FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
      WHERE ${SCOPE} AND p.prosecdef AND ${PUB}`);
    assert.deepEqual(sec.rows.map(x => x.f), [], 'SECURITY DEFINER function reachable by PUBLIC');
    const tot = await c.query(`SELECT count(*) n FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
      WHERE ${SCOPE} AND NOT ${EXT_OWNED}`);
    assert.ok(Number(tot.rows[0].n) > 0, 'no application functions inspected: gate would be vacuous');
    const ext = await c.query(`SELECT e.extname, count(*) n FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
      JOIN pg_depend d ON d.objid = p.oid AND d.classid = 'pg_proc'::regclass AND d.deptype = 'e'
      JOIN pg_extension e ON e.oid = d.refobjid
      WHERE ${PUB} GROUP BY e.extname ORDER BY 2 DESC`);
    console.log(`item26: ${tot.rows[0].n} application functions, 0 PUBLIC-executable; extension surface ${ext.rows.map(r => r.extname + '=' + r.n).join(',') || 'none'}`);
  } finally { await c.end(); }
});

test('item26b: PUBLIC holds no CREATE on non-system schemas', async (t) => {
  if (!D) {
    if (process.env.OPSCORE_REQUIRE_LIVE_DB === '1') {
      assert.fail('OPSCORE_REQUIRE_LIVE_DB=1 requires OPSCORE_POOL_TEST_DATABASE_URL: item26b must not be skipped');
    }
    t.skip('live PG required (no database URL; local run only)');
    return;
  }
  const { Client } = require('pg');
  const c = new Client({ connectionString: D });
  await c.connect();
  try {
    const rows = await c.query(`
      SELECT n.nspname
        FROM pg_namespace n
       WHERE n.nspname NOT IN ('pg_catalog','information_schema','pg_toast')
         AND n.nspname NOT LIKE 'pg_temp%'
         AND n.nspname NOT LIKE 'pg_toast_temp%'
         AND has_schema_privilege('public', n.oid, 'CREATE')
       ORDER BY 1`);
    assert.deepEqual(rows.rows.map(r => r.nspname), [],
      'PUBLIC must not hold CREATE on application schemas');
  } finally {
    await c.end();
  }
});
