'use strict';
/**
 * Item 22 — runtime/worker/migrator cannot escalate or create schema objects.
 * The role set is read from the live deployment. The live DDL attempt runs when the harness
 * user can impersonate the role; when it cannot, ownership and schema-CREATE privileges are
 * asserted directly, so the gate never passes without evidence.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const D = process.env.OPSCORE_POOL_TEST_DATABASE_URL || process.env.DATABASE_URL || '';
const CANDIDATES = ['opscore_runtime','opscore_app','opscore_worker','opscore_migrator'];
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
    const roles = (await c.query('SELECT rolname FROM pg_roles WHERE rolname = ANY($1) ORDER BY rolname',[CANDIDATES])).rows.map(r => r.rolname);
    assert.ok(roles.includes('opscore_runtime'), 'opscore_runtime must exist: the runtime boundary cannot be evaluated');
    assert.ok(roles.length >= 2, `expected the deployment to create application roles, found ${roles.length}`);
    for (const r of roles) {
      const a = (await c.query('SELECT rolsuper,rolbypassrls,rolcreaterole,rolcreatedb FROM pg_roles WHERE rolname=$1',[r])).rows[0];
      assert.equal(a.rolsuper, false, `${r} superuser`);
      assert.equal(a.rolbypassrls, false, `${r} bypassrls`);
      assert.equal(a.rolcreaterole, false, `${r} createrole`);
      assert.equal(a.rolcreatedb, false, `${r} createdb`);
    }
    let live = 0; const catalog = [];
    for (const r of roles) {
      const canImpersonate = (await c.query("SELECT pg_has_role(current_user,$1,'MEMBER') m",[r])).rows[0].m;
      if (canImpersonate) {
        await c.query(`SET ROLE ${r}`);
        await assert.rejects(() => c.query('CREATE TABLE public.opsc_denied(id int)'), /permission denied/i);
        await c.query('RESET ROLE');
        live++;
        continue;
      }
      const owned = (await c.query('SELECT count(*)::int n FROM pg_class c JOIN pg_roles ro ON ro.oid=c.relowner WHERE ro.rolname=$1',[r])).rows[0].n;
      assert.equal(owned, 0, `${r} owns relations`);
      const schemaCreate = (await c.query("SELECT count(*)::int n FROM pg_namespace n WHERE n.nspname NOT LIKE 'pg\\_%' AND has_schema_privilege($1,n.oid,'CREATE')",[r])).rows[0].n;
      assert.equal(schemaCreate, 0, `${r} holds CREATE on a schema`);
      catalog.push(r);
    }
    console.log(`item22: ${roles.length} roles (${roles.join('/')}) no superuser/bypassrls/createrole/createdb; live DDL denial ${live}/${roles.length}${catalog.length ? ', catalog ownership+CREATE proof for ' + catalog.join('/') : ''}`);
  } finally { await c.end(); }
});
