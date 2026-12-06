'use strict';
/** Item 26 — no public-schema function is executable by PUBLIC. */
const test = require('node:test');
const assert = require('node:assert/strict');
const D = process.env.OPSCORE_POOL_TEST_DATABASE_URL || process.env.DATABASE_URL || '';
test('item26: PUBLIC holds no EXECUTE on any public-schema function', async (t) => {
  if (!D) { t.skip('live PG required'); return; }
  const { Client } = require('pg'); const c = new Client({ connectionString: D }); await c.connect();
  try {
    const r = await c.query(`SELECT p.oid::regprocedure::text f FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
      WHERE n.nspname='public' AND (p.proacl IS NULL OR EXISTS (SELECT 1 FROM aclexplode(p.proacl) a WHERE a.grantee=0))`);
    assert.deepEqual(r.rows.map(x=>x.f), [], 'functions still executable by PUBLIC');
    const sec = await c.query(`SELECT count(*) n FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
      WHERE n.nspname='public' AND p.prosecdef AND (p.proacl IS NULL OR EXISTS (SELECT 1 FROM aclexplode(p.proacl) a WHERE a.grantee=0))`);
    assert.equal(sec.rows[0].n, '0', 'SECURITY DEFINER reachable by PUBLIC');
    const tot = await c.query(`SELECT count(*) n FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public'`);
    console.log(`item26: ${tot.rows[0].n} public functions, 0 PUBLIC-executable`);
  } finally { await c.end(); }
});
