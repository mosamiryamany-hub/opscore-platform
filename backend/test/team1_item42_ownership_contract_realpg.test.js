'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const URL = process.env.OPSC_T1_PG_URL;
const reason = 'OPSC_T1_PG_URL not set: item 42 requires a real PostgreSQL 18 acceptance database';

test('item42: ownership, pinned definers and HMAC key default-deny RLS stay enforced', { skip: URL ? false : reason }, async () => {
  const { Client } = require('pg');
  const c = new Client({ connectionString: URL });
  let definerRoleActive = false;
  await c.connect();
  try {
    // The verifier role owns the private schema; the database owner intentionally
    // has no direct schema USAGE. Exercise the catalog contract as the real owner.
    await c.query('SET ROLE opscore_auth_definer');
    definerRoleActive = true;

    // Exclude relations owned by installed extensions (e.g. PostGIS spatial_ref_sys).
    // Their owner is the extension installer, not the application's migration owner.
    const o = await c.query(`
      WITH extension_relations AS (
        SELECT DISTINCT d.objid
          FROM pg_depend d
         WHERE d.classid = 'pg_class'::regclass
           AND d.deptype = 'e'
      ),
      application_tables AS (
        SELECT pg_get_userbyid(c.relowner) AS owner
          FROM pg_class c
         WHERE c.relnamespace = 'public'::regnamespace
           AND c.relkind = 'r'
           AND NOT EXISTS (SELECT 1 FROM extension_relations e WHERE e.objid = c.oid)
      )
      SELECT count(DISTINCT owner)::int AS n,
             coalesce(string_agg(DISTINCT owner, ',' ORDER BY owner), '') AS owners
        FROM application_tables`);
    assert.equal(o.rows[0].n, 1,
      'non-extension public application tables must have one migration owner: ' + o.rows[0].owners);

    const s = await c.query(`select pg_get_userbyid(nspowner) as owner
      from pg_namespace where nspname='opscore_security'`);
    assert.ok(s.rowCount, 'opscore_security schema missing');
    assert.equal(s.rows[0].owner, 'opscore_auth_definer',
      'opscore_security owned by ' + s.rows[0].owner);

    const k = await c.query(`select pg_get_userbyid(relowner) as owner,
        relrowsecurity as rls, relforcerowsecurity as forced
      from pg_class where oid = to_regclass('opscore_security.context_hmac_keys')`);
    assert.ok(k.rowCount, 'context_hmac_keys missing');
    assert.equal(k.rows[0].owner, 'opscore_auth_definer',
      'HMAC key table not owned by the definer role');
    assert.equal(k.rows[0].rls, true,
      'HMAC key table must use default-deny row-level security');
    assert.equal(k.rows[0].forced, true,
      'HMAC key table must FORCE row-level security');

    const policies = await c.query(`select count(*)::int as n from pg_policies
      where schemaname='opscore_security' and tablename='context_hmac_keys'`);
    assert.equal(policies.rows[0].n, 0,
      'global HMAC key table should remain default-deny without caller policies');

    const secdef = await c.query(`select count(*)::int as n
      from pg_proc p join pg_namespace n on n.oid=p.pronamespace
      where p.prosecdef and n.nspname='opscore_security'
        and (p.proconfig is null or not exists (
          select 1 from unnest(p.proconfig) x where x like 'search_path=%'))`);
    assert.equal(secdef.rows[0].n, 0,
      'SECURITY DEFINER helper without pinned search_path');

    const leaked = await c.query(`select count(*)::int as n
      from pg_proc p join pg_namespace n on n.oid=p.pronamespace
      where n.nspname='opscore_security'
        and has_function_privilege('public', p.oid, 'EXECUTE')`);
    assert.equal(leaked.rows[0].n, 0,
      'opscore_security function executable by PUBLIC');
  } finally {
    if (definerRoleActive) await c.query('RESET ROLE').catch(() => {});
    await c.end();
  }
});
