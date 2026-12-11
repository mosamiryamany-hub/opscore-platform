'use strict';

/**
 * Ledger item 48 — Backup restore preserves RLS/ACL.
 *
 * The restore drill proves that row level security and policies survive a restore, but
 * it dumps and restores with --no-owner and --no-acl, so object ownership and
 * GRANT/REVOKE were never certified. This test closes exactly that half.
 *
 * It builds a schema whose objects are owned by a dedicated role, with grants to a second
 * role, a REVOKE from PUBLIC, a sequence, a function and a forced RLS policy. It captures
 * the catalogue state, produces a custom-format archive with the same flag contract as the
 * backup path in `OPSC_BACKUP_ACL_MODE=preserve` (no --no-owner, no --no-acl), drops the
 * schema, restores the archive, and then compares the catalogue byte for byte:
 *
 *   - schema, table, sequence and function owners;
 *   - table and sequence ACLs, function ACL, including the absence of PUBLIC grants;
 *   - RLS and FORCE RLS flags and the policy definition;
 *   - and then, behaviourally: the reader role sees only its own tenant through the
 *     restored policy, so the restore did not widen any privilege.
 *
 * Runs only when OPSC_PG_TEST_URL points at a disposable database. pg_dump and pg_restore
 * are executed inside the PostgreSQL service container, which is how the drill does it.
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { Pool } = require('pg');

const RAW_URL = String(process.env.OPSC_PG_TEST_URL || '').trim();
const IMAGE = String(process.env.OPSC_RESTORE_DOCKER_IMAGE || 'postgis/postgis:18-3.7').trim();
const DISPOSABLE = (() => {
  try {
    return /test|testing|ci|disposable|scratch|acceptance/i.test(
      decodeURIComponent(new URL(RAW_URL).pathname.replace(/^\/+/, ''))
    );
  } catch {
    return false;
  }
})();
const SKIP = !RAW_URL
  ? 'OPSC_PG_TEST_URL not set'
  : DISPOSABLE
    ? false
    : 'OPSC_PG_TEST_URL does not name a disposable database';

const evidence = {
  schemaVersion: 'opscore.postgres-restore-owner-acl.v1',
  productionCertification: false,
  skipped: Boolean(SKIP),
  skipReason: SKIP || null,
  checks: [],
};

function publish() {
  const reportPath = String(process.env.OPSC_OWNER_ACL_REPORT_PATH || '').trim();
  if (reportPath) fs.writeFileSync(reportPath, JSON.stringify(evidence, null, 2) + '\n', { mode: 0o644 });
}

function docker(args, options = {}) {
  const result = spawnSync('docker', args, { encoding: null, maxBuffer: 256 * 1024 * 1024, ...options });
  if (result.error) throw new Error('DOCKER_UNAVAILABLE: ' + result.error.message);
  return result;
}

function findContainer() {
  const explicit = String(process.env.OPSC_RESTORE_DOCKER_CONTAINER || '').trim();
  if (/^[a-f0-9]{12,64}$/i.test(explicit)) return explicit;
  const listed = docker(['ps', '--filter', 'ancestor=' + IMAGE, '--format', '{{.ID}}']);
  if (listed.status !== 0) throw new Error('DOCKER_PS_FAILED');
  const ids = String(listed.stdout || '').trim().split(/\s+/).filter(Boolean);
  if (!ids.length) throw new Error('POSTGRES_SERVICE_CONTAINER_NOT_FOUND');
  return ids[0];
}

async function captureCatalog(pool, schema) {
  const one = async (sql, params) => (await pool.query(sql, params)).rows;
  const schemaRow = (await one(
    'SELECT n.nspname AS name, r.rolname AS owner FROM pg_namespace n JOIN pg_roles r ON r.oid = n.nspowner WHERE n.nspname = $1',
    [schema]
  ))[0];
  const relations = await one(
    "SELECT c.relname AS name, c.relkind AS kind, r.rolname AS owner, " +
      "COALESCE((SELECT array_to_string(c.relacl, ',') FROM pg_class cc WHERE cc.oid = c.oid), '') AS acl " +
      'FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace JOIN pg_roles r ON r.oid = c.relowner ' +
      "WHERE n.nspname = $1 AND c.relkind IN ('r','S','v','m') ORDER BY c.relname",
    [schema]
  );
  const functions = await one(
    'SELECT p.proname AS name, r.rolname AS owner, ' +
      "COALESCE(array_to_string(p.proacl, ','), '') AS acl " +
      'FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace JOIN pg_roles r ON r.oid = p.proowner ' +
      'WHERE n.nspname = $1 ORDER BY p.proname',
    [schema]
  );
  const policies = await one(
    'SELECT c.relname AS table_name, p.polname AS policy_name, p.polpermissive AS permissive, ' +
      'p.polcmd AS command, COALESCE(p.polroles::text, \'\') AS roles, ' +
      "COALESCE(pg_get_expr(p.polqual, p.polrelid), '') AS using_expr, " +
      "COALESCE(pg_get_expr(p.polwithcheck, p.polrelid), '') AS check_expr " +
      'FROM pg_policy p JOIN pg_class c ON c.oid = p.polrelid JOIN pg_namespace n ON n.oid = c.relnamespace ' +
      'WHERE n.nspname = $1 ORDER BY c.relname, p.polname',
    [schema]
  );
  const rls = (await one(
    'SELECT c.relname AS name, c.relrowsecurity AS rls, c.relforcerowsecurity AS force_rls ' +
      'FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace ' +
      "WHERE n.nspname = $1 AND c.relkind = 'r' ORDER BY c.relname",
    [schema]
  ));
  const normalizeAcl = (acl) =>
    String(acl || '')
      .split(',')
      .map((entry) => entry.trim())
      .filter(Boolean)
      .sort();
  return {
    schema: { name: schemaRow.name, owner: schemaRow.owner },
    relations: relations.map((row) => ({ ...row, acl: normalizeAcl(row.acl) })),
    functions: functions.map((row) => ({ ...row, acl: normalizeAcl(row.acl) })),
    policies,
    rls,
  };
}

test('item48: restore preserves ownership, ACL, GRANT/REVOKE and RLS', { skip: SKIP }, async (t) => {
  const url = new URL(RAW_URL);
  const database = decodeURIComponent(url.pathname.replace(/^\/+/, ''));
  const password = decodeURIComponent(url.password || '');
  const username = decodeURIComponent(url.username || 'postgres');
  const runId = crypto.randomBytes(4).toString('hex');
  const schema = 'opscore_acl_' + runId;
  const ownerRole = 'opscore_acl_owner_' + runId;
  const readerRole = 'opscore_acl_reader_' + runId;
  const workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'opscore-owner-acl-'));
  const archivePath = path.join(workDir, 'schema.dump');
  const pool = new Pool({ connectionString: RAW_URL, max: 2, statement_timeout: 60000 });
  let container;
  let schemaCreated = false;
  const createdRoles = [];

  try {
    const identity = (await pool.query(
      "SELECT current_setting('server_version') AS v, current_setting('server_version_num')::int AS n, r.rolsuper AS s " +
        'FROM pg_roles r WHERE r.rolname = current_user'
    )).rows[0];
    assert.ok(Number(identity.n) >= 180000, 'PostgreSQL 18 required, got ' + identity.v);
    assert.equal(identity.s, true, 'the restore proof needs a superuser connection');

    await pool.query('CREATE ROLE "' + ownerRole + '" NOLOGIN');
    createdRoles.push(ownerRole);
    await pool.query('CREATE ROLE "' + readerRole + '" NOLOGIN');
    createdRoles.push(readerRole);

    await pool.query('CREATE SCHEMA "' + schema + '" AUTHORIZATION "' + ownerRole + '"');
    schemaCreated = true;
    await pool.query('SET ROLE "' + ownerRole + '"');
    await pool.query(
      'CREATE TABLE "' + schema + '".tenant_docs (id serial PRIMARY KEY, organization_id text NOT NULL, payload text NOT NULL)'
    );
    await pool.query("CREATE SEQUENCE \"" + schema + '".tenant_docs_manual_seq');
    await pool.query(
      'CREATE FUNCTION "' + schema + '".tenant_doc_count(p_org text) RETURNS bigint LANGUAGE sql STABLE AS $fn$ ' +
        'SELECT count(*) FROM "' + schema + '".tenant_docs WHERE organization_id = p_org $fn$'
    );
    await pool.query('ALTER TABLE "' + schema + '".tenant_docs ENABLE ROW LEVEL SECURITY');
    await pool.query('ALTER TABLE "' + schema + '".tenant_docs FORCE ROW LEVEL SECURITY');
    await pool.query(
      'CREATE POLICY tenant_docs_scope ON "' + schema + '".tenant_docs ' +
        "USING (organization_id = current_setting('opscore.acl_tenant', true)) " +
        "WITH CHECK (organization_id = current_setting('opscore.acl_tenant', true))"
    );
    await pool.query('RESET ROLE');

    await pool.query('GRANT USAGE ON SCHEMA "' + schema + '" TO "' + readerRole + '"');
    await pool.query('GRANT SELECT ON "' + schema + '".tenant_docs TO "' + readerRole + '"');
    await pool.query('REVOKE ALL ON "' + schema + '".tenant_docs FROM PUBLIC');
    await pool.query('GRANT USAGE ON SEQUENCE "' + schema + '".tenant_docs_manual_seq TO "' + readerRole + '"');
    await pool.query('GRANT EXECUTE ON FUNCTION "' + schema + '".tenant_doc_count(text) TO "' + readerRole + '"');
    await pool.query('REVOKE ALL ON FUNCTION "' + schema + '".tenant_doc_count(text) FROM PUBLIC');

    await pool.query(
      'INSERT INTO "' + schema + "\".tenant_docs (organization_id, payload) VALUES ('tenant-a','a1'),('tenant-a','a2'),('tenant-b','b1')"
    );

    const before = await captureCatalog(pool, schema);
    evidence.checks.push({
      id: 'catalog-captured-before-dump',
      status: 'PASS',
      relations: before.relations.length,
      functions: before.functions.length,
      policies: before.policies.length,
    });

    container = findContainer();
    const pgEnv = { PGPASSWORD: password };
    const dump = docker([
      'exec', '-e', 'PGPASSWORD=' + pgEnv.PGPASSWORD, container,
      'pg_dump', '--format=custom', '--host=127.0.0.1', '--port=5432',
      '--username=' + username, '--dbname=' + database, '--schema=' + schema,
    ]);
    assert.equal(dump.status, 0, 'pg_dump failed: ' + String(dump.stderr || '').slice(0, 800));
    assert.ok(dump.stdout && dump.stdout.length > 512, 'archive too small: ' + (dump.stdout || '').length);
    fs.writeFileSync(archivePath, dump.stdout);
    evidence.checks.push({ id: 'owner-acl-preserving-dump', status: 'PASS', bytes: dump.stdout.length });

    await pool.query('DROP SCHEMA "' + schema + '" CASCADE');
    schemaCreated = false;
    const gone = (await pool.query('SELECT count(*)::int AS n FROM pg_namespace WHERE nspname = $1', [schema])).rows[0].n;
    assert.equal(gone, 0, 'schema still present after drop');

    const restore = docker(
      [
        'exec', '-i', '-e', 'PGPASSWORD=' + pgEnv.PGPASSWORD, container,
        'pg_restore', '--exit-on-error', '--host=127.0.0.1', '--port=5432',
        '--username=' + username, '--dbname=' + database,
      ],
      { input: fs.readFileSync(archivePath) }
    );
    assert.equal(restore.status, 0, 'pg_restore failed: ' + String(restore.stderr || '').slice(0, 800));
    schemaCreated = true;
    evidence.checks.push({ id: 'pg_restore_completed', status: 'PASS' });

    const after = await captureCatalog(pool, schema);
    assert.deepEqual(after.schema, before.schema, 'schema owner changed across restore');
    assert.deepEqual(after.relations, before.relations, 'relation owner or ACL changed across restore');
    assert.deepEqual(after.functions, before.functions, 'function owner or ACL changed across restore');
    assert.deepEqual(after.policies, before.policies, 'RLS policy changed across restore');
    assert.deepEqual(after.rls, before.rls, 'RLS flags changed across restore');
    evidence.checks.push({
      id: 'catalog-equal-after-restore',
      status: 'PASS',
      schemaOwner: after.schema.owner,
      relations: after.relations.length,
      functions: after.functions.length,
      policies: after.policies.length,
    });

    const tableAcl = after.relations.find((row) => row.name === 'tenant_docs');
    const publicGrants = tableAcl.acl.filter((entry) => entry.startsWith('='));
    assert.deepEqual(publicGrants, [], 'restore granted PUBLIC privileges that the source did not have');
    const readerEntry = tableAcl.acl.find((entry) => entry.startsWith(readerRole + '='));
    assert.ok(readerEntry, 'reader grant missing after restore');
    assert.ok(!/w|a|d|D/.test(readerEntry.split('=')[1].split('/')[0]), 'reader gained a write privilege: ' + readerEntry);
    evidence.checks.push({ id: 'no-widened-privileges', status: 'PASS', readerEntry, publicGrants });

    const behaviour = await (async () => {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await client.query('SET LOCAL ROLE "' + readerRole + '"');
        await client.query("SELECT set_config('opscore.acl_tenant', 'tenant-a', true)");
        const visible = (await client.query('SELECT organization_id, count(*)::int AS n FROM "' + schema + '".tenant_docs GROUP BY organization_id')).rows;
        let crossTenantBlocked = false;
        try {
          await client.query("SELECT set_config('opscore.acl_tenant', 'tenant-b', true)");
          const b = (await client.query('SELECT count(*)::int AS n FROM "' + schema + '".tenant_docs WHERE organization_id = $1', ['tenant-a'])).rows[0].n;
          crossTenantBlocked = b === 0;
        } catch {
          crossTenantBlocked = true;
        }
        await client.query('ROLLBACK');
        return { visible, crossTenantVisibleToA: crossTenantBlocked };
      } finally {
        client.release();
      }
    })();

    assert.deepEqual(
      behaviour.visible.map((row) => row.organization_id),
      ['tenant-a'],
      'restored RLS policy did not confine the reader to its own tenant: ' + JSON.stringify(behaviour.visible)
    );
    assert.equal(behaviour.crossTenantVisibleToA, true, 'reader could read another tenant after restore');
    evidence.checks.push({
      id: 'restored-policy-confines-reader',
      status: 'PASS',
      visibleTenants: behaviour.visible.map((row) => row.organization_id),
    });

    evidence.status = 'PASS';
  } finally {
    if (schemaCreated) await pool.query('DROP SCHEMA IF EXISTS "' + schema + '" CASCADE').catch(() => {});
    for (const role of createdRoles) {
      await pool.query('DROP OWNED BY "' + role + '"').catch(() => {});
      await pool.query('DROP ROLE IF EXISTS "' + role + '"').catch(() => {});
    }
    await pool.end().catch(() => {});
    fs.rmSync(workDir, { recursive: true, force: true });
    publish();
  }
});
