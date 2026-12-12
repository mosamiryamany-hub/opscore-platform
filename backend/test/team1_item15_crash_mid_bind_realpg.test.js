'use strict';
// Item 15: terminate the PostgreSQL backend while a tenant-bound transaction
// contains an uncommitted row. Consume the client's asynchronous error event;
// assertions are made against database state, not the client exception alone.
const { test } = require('node:test');
const assert = require('node:assert/strict');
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

    // node-postgres emits an asynchronous error when an idle backend is terminated.
    // Register before pg_terminate_backend so it cannot become an uncaught event.
    let firstTerminationError;
    let resolveTermination;
    const termination = new Promise((resolve, reject) => {
      resolveTermination = resolve;
      const timer = setTimeout(() => reject(new Error('backend termination error event not observed')), 5000);
      // Keep a persistent listener: node-postgres may emit more than one socket/client
      // error while the backend is being torn down. A once-listener leaves later
      // asynchronous errors unhandled and turns this expected fault into an
      // uncaughtException in node:test.
      victim.on('error', err => {
        if (!firstTerminationError) {
          firstTerminationError = err;
          clearTimeout(timer);
          resolveTermination(err);
        }
      });
    });
    const r = await ctl.query('select pg_terminate_backend($1) as ok', [pid]);
    assert.equal(r.rows[0].ok, true, 'could not terminate the mid-bind backend');
    const victimError = await termination;
    assert.equal(victimError.code, '57P01', 'expected PostgreSQL admin_shutdown SQLSTATE');

    await victim.end().catch(() => {});
    const after = await ctl.query('select count(*)::int as n from opscore_t1_probe.rows_t');
    assert.equal(after.rows[0].n, 0, 'uncommitted row survived a mid-bind crash');

    const fresh = new Client({ connectionString: URL });
    await fresh.connect();
    try {
      const v = (await fresh.query("select coalesce(current_setting('opscore.tenant_id', true),'') as v")).rows[0].v;
      assert.equal(v, '', 'tenant GUC survived the crash on a fresh session');
    } finally {
      await fresh.end();
    }
  } finally {
    await ctl.query('drop schema if exists opscore_t1_probe cascade').catch(() => {});
    await ctl.end();
  }
});
