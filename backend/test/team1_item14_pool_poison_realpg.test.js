'use strict';
const { test } = require('node:test');
const assert = require('node:assert');
const URL = process.env.OPSC_T1_PG_URL;
const reason = 'OPSC_T1_PG_URL not set: item 14 requires a real PostgreSQL 18 acceptance database';
test('item14: a reused pooled session cannot carry tenant GUC after an aborted bind', { skip: URL ? false : reason }, async () => {
  const { Pool } = require('pg');
  const pool = new Pool({ connectionString: URL, max: 1 });
  try {
    const a = await pool.connect();
    let pidA;
    try {
      pidA = (await a.query('select pg_backend_pid() as pid')).rows[0].pid;
      await a.query('begin');
      await a.query("select set_config('opscore.tenant_id','tenant-a',true)");
      let threw = false;
      try { throw new Error('handler_failure_after_bind'); } catch (e) { threw = true; assert.equal(e.message, 'handler_failure_after_bind'); }
      assert.ok(threw);
      await a.query('rollback');
    } finally { a.release(); }
    const b = await pool.connect();
    try {
      const pidB = (await b.query('select pg_backend_pid() as pid')).rows[0].pid;
      assert.equal(pidA, pidB, 'pool did not reuse the backend connection, poisoning cannot be assessed');
      const v = (await b.query("select coalesce(current_setting('opscore.tenant_id', true),'') as v")).rows[0].v;
      assert.equal(v, '', 'tenant GUC leaked on the reused pooled connection: ' + v);
      await b.query('begin');
      const v2 = (await b.query("select coalesce(current_setting('opscore.tenant_id', true),'') as v")).rows[0].v;
      assert.equal(v2, '', 'tenant GUC observable inside the next transaction');
      await b.query('rollback');
    } finally { b.release(); }
  } finally { await pool.end(); }
});
