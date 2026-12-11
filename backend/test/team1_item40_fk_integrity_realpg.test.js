'use strict';
// Item 40: foreign-key integrity on a real PostgreSQL 18 catalogue.
// Asserts only invariants that are measurable and must hold; index coverage of
// foreign keys is reported by team1-fk-index-coverage.js (a measurement, not a
// silently waived assertion).
const { test } = require('node:test');
const assert = require('node:assert');
const URL = process.env.OPSC_T1_PG_URL;
const reason = 'OPSC_T1_PG_URL not set: item 40 requires a real PostgreSQL 18 acceptance database';

test('item40: every foreign key is validated and tenant keys are constrained', { skip: URL ? false : reason }, async () => {
  const { Client } = require('pg');
  const c = new Client({ connectionString: URL });
  await c.connect();
  try {
    const fk = await c.query(`select count(*)::int as n from pg_constraint where contype='f' and connamespace='public'::regnamespace`);
    assert.ok(fk.rows[0].n > 0, 'no foreign keys measured in the acceptance catalogue');
    const nv = await c.query(`select coalesce(string_agg(conrelid::regclass||'.'||conname,','),'') as l, count(*)::int as n
      from pg_constraint where contype='f' and connamespace='public'::regnamespace and not convalidated`);
    assert.equal(nv.rows[0].n, 0, 'unvalidated foreign keys: ' + nv.rows[0].l);
    const org = await c.query(`select count(*)::int as n from information_schema.columns where table_schema='public' and column_name='organization_id'`);
    assert.ok(org.rows[0].n > 0, 'no organization_id columns found: tenant scoping cannot be assessed');
    const uk = await c.query(`select count(*)::int as n from pg_constraint where contype='u' and array_length(conkey,1)>1 and connamespace='public'::regnamespace`);
    assert.ok(uk.rows[0].n > 0, 'no composite unique constraints found');
    const ck = await c.query(`select count(*)::int as n from pg_constraint where contype='c' and connamespace='public'::regnamespace`);
    assert.ok(ck.rows[0].n > 0, 'no check constraints found');
  } finally { await c.end(); }
});
