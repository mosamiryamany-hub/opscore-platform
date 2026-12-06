'use strict';
/** Item 21 — every user table enforces RLS with FORCE ROW LEVEL SECURITY. */
const test = require('node:test');
const assert = require('node:assert/strict');
const D = process.env.OPSCORE_POOL_TEST_DATABASE_URL || process.env.DATABASE_URL || '';
const ALLOW = new Set(['spatial_ref_sys']);
test('item21: RLS + FORCE RLS on every user table (allowlist: PostGIS catalog)', async (t) => {
  if (!D) { t.skip('live PG required'); return; }
  const { Client } = require('pg'); const c = new Client({ connectionString: D }); await c.connect();
  try {
    const q = await c.query(`SELECT n.nspname||'.'||c.relname fq, c.relrowsecurity rls, c.relforcerowsecurity force
      FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
      WHERE c.relkind='r' AND n.nspname NOT IN ('pg_catalog','information_schema')`);
    assert.ok(q.rows.length > 50, `catalog too small (${q.rows.length})`);
    const bad = q.rows.filter(r => (!r.rls || !r.force) && !ALLOW.has(r.fq.split('.')[1]));
    assert.deepEqual(bad, [], 'tables missing RLS/FORCE');
    const np = await c.query(`SELECT n.nspname||'.'||c.relname fq FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
      WHERE c.relkind='r' AND n.nspname NOT IN ('pg_catalog','information_schema') AND c.relrowsecurity
      AND NOT EXISTS (SELECT 1 FROM pg_policy p WHERE p.polrelid=c.oid)`);
    assert.deepEqual(np.rows.map(r=>r.fq).filter(f=>!ALLOW.has(f.split('.')[1])), []);
    const cov = await c.query(`SELECT count(*) FILTER (WHERE c.relforcerowsecurity) forced, count(*) total FROM pg_class c
      JOIN pg_namespace n ON n.oid=c.relnamespace WHERE c.relkind='r' AND n.nspname NOT IN ('pg_catalog','information_schema')`);
    console.log(`item21: forced=${cov.rows[0].forced}/${cov.rows[0].total} allowlisted=spatial_ref_sys`);
  } finally { await c.end(); }
});
