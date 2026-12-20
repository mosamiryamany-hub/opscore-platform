'use strict';
// Closure evidence for the 063 -> 086 cascade root cause.
// 063 runs CREATE SCHEMA opscore_security AUTHORIZATION opscore_auth_definer, so the
// applying role must hold a SET-capable, INHERIT membership in that role. The applied
// migration text is immutable (sha256 pinned by the restore proof and the production
// ledger), so the fix is provisioning + a fail-closed runner preflight - never an edit
// to 063 itself.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');

const MIGRATION_063_SHA256 =
  '74e944d47693d4928fd908478c17016c41b940c238e1542ed18052f00b0dcc6f';

test('063 applied text stays byte-identical (sha256 pin shared with the restore proof)', () => {
  const sha = crypto
    .createHash('sha256')
    .update(read('sql/postgres/063_signed_tenant_context_verifier.sql'), 'utf8')
    .digest('hex');
  assert.equal(sha, MIGRATION_063_SHA256);
});

test('runner fails closed with an actionable code when the apply role lacks definer membership', () => {
  const runner = read('scripts/apply-postgres-migrations.js');
  assert.match(runner, /MIGRATION_APPLY_ROLE_NEEDS_DEFINER_MEMBERSHIP/);
  assert.match(runner, /pg_has_role\(current_user,'opscore_auth_definer','MEMBER'\)/);
  assert.match(runner, /pg_has_role\(current_user,'opscore_auth_definer','SET'\)/);
  assert.match(runner, /pg_has_role\(current_user,'opscore_auth_definer','USAGE'\)/);
  assert.match(runner, /GRANT opscore_auth_definer TO '?\+?info\.role/);
  assert.match(runner, /WITH INHERIT TRUE, SET TRUE/);
});

test('self-hosted bootstrap creates the definer role and grants INHERIT+SET membership', () => {
  const init = read('docker/postgres-init/10-opscore-roles.sh');
  assert.match(
    init,
    /CREATE ROLE opscore_auth_definer NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION BYPASSRLS/
  );
  assert.match(init, /GRANT opscore_auth_definer TO neondb_owner WITH INHERIT TRUE, SET TRUE/);
});

const URL = process.env.OPSC_T1_PG_URL;
const reason = 'OPSC_T1_PG_URL not set: requires a PostgreSQL database at the migration tip';

test('live: verifier schema, HMAC table and verified_tenant_context() are owned by the definer role', { skip: URL ? false : reason }, async () => {
  const { Client } = require('pg');
  const c = new Client({ connectionString: URL });
  await c.connect();
  try {
    const identity = await c.query(
      `SELECT current_user AS role,
              pg_has_role(current_user,'opscore_auth_definer','MEMBER') AS definer_member,
              pg_has_role(current_user,'opscore_auth_definer','SET') AS definer_set,
              pg_has_role(current_user,'opscore_auth_definer','USAGE') AS definer_inherit`
    );
    assert.equal(identity.rows[0].role, 'neondb_owner', 'live migration-owner proof must use the actual migration role');
    assert.equal(identity.rows[0].definer_member, true, 'migration owner must be a member of opscore_auth_definer');
    assert.equal(identity.rows[0].definer_set, true, 'migration owner must be able to SET ROLE opscore_auth_definer');
    assert.equal(identity.rows[0].definer_inherit, true, 'migration owner must inherit definer-owned schema privileges');
    const definer = await c.query(
      `SELECT rolcanlogin, rolsuper, rolbypassrls, rolcreatedb, rolcreaterole
         FROM pg_roles WHERE rolname='opscore_auth_definer'`
    );
    assert.equal(definer.rowCount, 1);
    assert.deepEqual(definer.rows[0], {
      rolcanlogin: false, rolsuper: false, rolbypassrls: true,
      rolcreatedb: false, rolcreaterole: false
    });
    const schema = await c.query(
      "SELECT pg_get_userbyid(nspowner) AS owner FROM pg_namespace WHERE nspname='opscore_security'"
    );
    assert.equal(schema.rows[0] && schema.rows[0].owner, 'opscore_auth_definer');
    const fn = await c.query(
      `SELECT pg_get_userbyid(p.proowner) AS owner, p.prosecdef
         FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
        WHERE n.nspname='opscore_security' AND p.proname='verified_tenant_context'`
    );
    assert.equal(fn.rowCount, 1, 'opscore_security.verified_tenant_context() missing (063 not applied)');
    assert.equal(fn.rows[0].owner, 'opscore_auth_definer');
    assert.equal(fn.rows[0].prosecdef, true);
    const tbl = await c.query(
      "SELECT pg_get_userbyid(relowner) AS owner FROM pg_class WHERE oid='opscore_security.context_hmac_keys'::regclass"
    );
    assert.equal(tbl.rows[0].owner, 'opscore_auth_definer');
  } finally {
    await c.end();
  }
});

test('live: runtime role is not a member of the definer and cannot read HMAC keys', { skip: URL ? false : reason }, async () => {
  const { Client } = require('pg');
  const c = new Client({ connectionString: URL });
  await c.connect();
  try {
    const r = await c.query(
      `SELECT pg_has_role('opscore_runtime','opscore_auth_definer','MEMBER') AS member,
              has_table_privilege('opscore_runtime','opscore_security.context_hmac_keys','SELECT') AS key_read,
              has_function_privilege('opscore_runtime','opscore_security.verified_tenant_context()','EXECUTE') AS exec`
    );
    assert.equal(r.rows[0].member, false, 'opscore_runtime must never be a member of opscore_auth_definer');
    assert.equal(r.rows[0].key_read, false, 'runtime must not read opscore_security.context_hmac_keys');
    assert.equal(r.rows[0].exec, true, 'runtime must be able to execute the verifier');
  } finally {
    await c.end();
  }
});
