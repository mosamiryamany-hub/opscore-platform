'use strict';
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
    assert.equal(s.rows[0].owner, 'opscore_auth_definer', 'opscore_security owned by ' + s.rows[0].owner + ' instead of the definer role');
    const k = await c.query(`select pg_get_userbyid(relowner) as owner, relrowsecurity as rls
      from pg_class where oid = to_regclass('opscore_security.context_hmac_keys')`);
    assert.ok(k.rowCount, 'context_hmac_keys missing');
    assert.equal(k.rows[0].owner, 'opscore_auth_definer', 'HMAC key table not owned by the definer role');
    assert.equal(k.rows[0].rls, true, 'HMAC key table must have row level security enabled');
  } finally { await c.end(); }
});
