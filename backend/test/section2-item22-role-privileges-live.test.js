'use strict';
/** Item 22 — runtime/worker/migrator cannot escalate or create schema objects. */
const test = require('node:test');
const assert = require('node:assert/strict');
const D = process.env.OPSCORE_POOL_TEST_DATABASE_URL || process.env.DATABASE_URL || '';
const ROLES = ['opscore_app','opscore_worker','opscore_migrator'];
test('item22: no app role is superuser / bypassrls / schema-writer + live DDL denial', async (t) => {
  if (!D) {
    if (process.env.OPSCORE_REQUIRE_LIVE_DB === '1') {
      assert.fail('OPSCORE_REQUIRE_LIVE_DB=1 requires OPSCORE_POOL_TEST_DATABASE_URL: item22 must not be skipped');
    }
    t.skip('live PG required (no database URL; local run only)');
    return;
  }
  const { Client } = require('pg'); const c = new Client({ connectionString: D }); await c.connect();
  try {
    for (const r of ROLES) {
      const a = (await c.query('SELECT rolsuper,rolbypassrls FROM pg_roles WHERE rolname=$1',[r])).rows[0];
      assert.ok(a, `${r} must exist`);
      assert.equal(a.rolsuper, false, `${r} superuser`);
      assert.equal(a.rolbypassrls, false, `${r} bypassrls`);
      assert.equal((await c.query(`SELECT has_schema_privilege($1,'public','CREATE') c`,[r])).rows[0].c, false, `${r} can CREATE`);
    }
    for (const r of ROLES) {
      await c.query(`SET ROLE ${r}`);
      await assert.rejects(() => c.query('CREATE TABLE public.opsc_denied(id int)'), /permission denied/i);
      await c.query('RESET ROLE');
    }
    console.log('item22: 3 roles x (no superuser / no bypassrls / no CREATE) + 3 live DDL denials');
  } finally { await c.end(); }
});
