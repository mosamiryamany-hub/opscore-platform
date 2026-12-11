'use strict';
// Item 15: crash mid tenant bind. The victim backend is terminated after it has
// bound a tenant GUC and written an uncommitted row. Assertions are made on the
// database, never on the victim's client-side error.
const { test } = require('node:test');
const assert = require('node:assert');
const URL = process.env.OPSC_T1_PG_URL;
const reason = 'OPSC_T1_PG_URL not set: item 15 requires a real PostgreSQL 18 acceptance database';

test('item15: backend terminated mid-bind leaves no row and no tenant state', { skip: URL ? false : reason }, async () => {
  const { Client } = require('pg');
  const ctl = new Client({ connectionString: URL });
  await ctl.connect();
  await ctl.query('drop schema if exists opscore_t1_probe cascade');
  await ctl.query('create schema opscore_t1_probe');
  await ctl.query('create table opscore_t1_probe.rows_t (id text primary key, tenant text not null)');
  try {
    const victim = new Client({ connectionString: URL });
    await victim.connect();
    const pid = (await victim.query('select pg_backend_pid() as pid')).rows[0].pid;
    await victim.query('begin');
    await victim.query("select set_config('opscore.tenant_id','tenant-crash',true)");
    await victim.query("insert into opscore_t1_probe.rows_t values ('k1','tenant-crash')");
    const bound = (await victim.query("select coalesce(current_setting('opscore.tenant_id', true),'') as v")).rows[0].v;
    assert.equal(bound, 'tenant-crash', 'tenant GUC was not bound before the crash');
    const r = await ctl.query('select pg_terminate_backend($1) as ok', [pid]);
    assert.equal(r.rows[0].ok, true, 'could not terminate the mid-bind backend');
    await new Promise(res => setTimeout(res, 400));
    // the victim may surface a connection error; that is the crash, not a failure
    try { await victim.query('select 1'); } catch (_) {}
    await victim.end().catch(() => {});
    const after = await ctl.query('select count(*)::int as n from opscore_t1_probe.rows_t');
    assert.equal(after.rows[0].n, 0, 'uncommitted row survived a mid-bind crash');
    const fresh = new Client({ connectionString: URL });
    await fresh.connect();
    const v = (await fresh.query("select coalesce(current_setting('opscore.tenant_id', true),'') as v")).rows[0].v;
    assert.equal(v, '', 'tenant GUC survived the crash on a fresh session');
    await fresh.end();
  } finally {
    await ctl.query('drop schema if exists opscore_t1_probe cascade');
    await ctl.end();
  }
});
