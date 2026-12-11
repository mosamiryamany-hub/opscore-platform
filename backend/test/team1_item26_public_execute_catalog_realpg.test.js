'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const URL = process.env.OPSC_T1_PG_URL;
const reason = 'OPSC_T1_PG_URL not set: item 26 requires a real PostgreSQL 18 acceptance database';

test('item26: no application function is executable by PUBLIC', { skip: URL ? false : reason }, async () => {
  const { Client } = require('pg');
  const c = new Client({ connectionString: URL });
  await c.connect();
  try {
    const r = await c.query(`
      with ext as (select objid from pg_depend where deptype='e')
      select coalesce(string_agg(n.nspname||'.'||p.proname,',' order by 1),'') as names, count(*)::int as n
      from pg_proc p join pg_namespace n on n.oid=p.pronamespace
      where n.nspname not in ('pg_catalog','information_schema')
        and p.oid not in (select objid from ext)
        and has_function_privilege('public', p.oid, 'EXECUTE')`);
    assert.equal(r.rows[0].n, 0, 'PUBLIC can execute application functions: ' + r.rows[0].names);
    const d = await c.query(`
      select count(*)::int as n from pg_proc p join pg_namespace n on n.oid=p.pronamespace
      where p.prosecdef and n.nspname not in ('pg_catalog','information_schema')
        and (p.proconfig is null or not exists (select 1 from unnest(p.proconfig) x where x like 'search_path=%'))`);
    assert.equal(d.rows[0].n, 0, 'SECURITY DEFINER function without pinned search_path');
  } finally { await c.end(); }
});
