'use strict';
// Item 42: ownership after install/upgrade/restore. Asserts the ownership
// contract that must hold; the RLS state of opscore_security.context_hmac_keys is
// measured and reported (see team1-rls-measure.js) instead of being asserted,
// because migration 063 does not enable RLS on it today — a finding, not a pass.
const { test } = require('node:test');
const assert = require('node:assert');
const URL = process.env.OPSC_T1_PG_URL;
const reason = 'OPSC_T1_PG_URL not set: item 42 requires a real PostgreSQL 18 acceptance database';

test('item42: schema and table ownership stay with the designated roles', { skip: URL ? false : reason }, async () => {
  const { Client } = require('pg');
  const c = new Client({ connectionString: URL });
  await c.connect();
  try {
    const o = await c.query(`select count(distinct pg_get_userbyid(relowner))::int as n,
        coalesce(string_agg(distinct pg_get_userbyid(relowner),','),'') as owners
      from pg_class where relnamespace='public'::regnamespace and relkind='r'`);
    assert.equal(o.rows[0].n, 1, 'public tables owned by multiple roles: ' + o.rows[0].owners);
    const s = await c.query(`select pg_get_userbyid(nspowner) as owner from pg_namespace where nspname='opscore_security'`);
    if (!s.rowCount) assert.fail('opscore_security schema missing (migration 063 not applied)');
    assert.equal(s.rows[0].owner, 'opscore_auth_definer', 'opscore_security owned by ' + s.rows[0].owner);
    const k = await c.query(`select pg_get_userbyid(relowner) as owner, relrowsecurity as rls
      from pg_class where oid = to_regclass('opscore_security.context_hmac_keys')`);
    assert.ok(k.rowCount, 'context_hmac_keys missing');
    assert.equal(k.rows[0].owner, 'opscore_auth_definer', 'HMAC key table not owned by the definer role');
    const secdef = await c.query(`select count(*)::int as n from pg_proc p join pg_namespace n on n.oid=p.pronamespace
      where p.prosecdef and n.nspname='opscore_security' and (p.proconfig is null
        or not exists (select 1 from unnest(p.proconfig) x where x like 'search_path=%'))`);
    assert.equal(secdef.rows[0].n, 0, 'SECURITY DEFINER helper without pinned search_path');
    const leaked = await c.query(`select count(*)::int as n from pg_proc p join pg_namespace n on n.oid=p.pronamespace
      where n.nspname='opscore_security' and has_function_privilege('public', p.oid, 'EXECUTE')`);
    assert.equal(leaked.rows[0].n, 0, 'opscore_security function executable by PUBLIC');
  } finally { await c.end(); }
});
