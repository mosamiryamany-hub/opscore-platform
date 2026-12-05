'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { Client } = require('pg');

const DATABASE_URL = process.env.OPSCORE_SECTION2_DATABASE_URL ||
  process.env.OPSCORE_POOL_TEST_ADMIN_DATABASE_URL ||
  process.env.OPSCORE_POOL_TEST_DATABASE_URL ||
  process.env.DATABASE_URL || '';
const REPORT_PATH = process.env.OPSCORE_SECTION2_REPORT_PATH || '';
const root = path.resolve(__dirname, '..');
const MIGRATION_PATH = path.join(root, 'sql', 'postgres', '081_revoke_public_execute_on_app_functions.sql');
const WORKFLOW_PATH = path.resolve(root, '..', '.github', 'workflows', 'digital-twin-postgres-live.yml');

function redact(url) {
  try { const u = new URL(url); return `${u.protocol}//${u.hostname}:${u.port || ''}/${u.pathname.slice(1)}`; }
  catch { return 'redacted-invalid-url'; }
}
function writeReport(payload) {
  if (!REPORT_PATH) return;
  fs.mkdirSync(path.dirname(REPORT_PATH), { recursive: true });
  const body = JSON.stringify(payload, null, 2) + '\n';
  fs.writeFileSync(REPORT_PATH, body);
  fs.writeFileSync(REPORT_PATH + '.sha256', crypto.createHash('sha256').update(body).digest('hex') + '  ' + path.basename(REPORT_PATH) + '\n');
}
function sslFor(url) { return /127\.0\.0\.1|localhost/.test(url) ? false : { rejectUnauthorized: true }; }

// This is intentionally explicit: only application-owned functions are in scope.
// Extension-owned functions (PostGIS/pgcrypto) are not application ACLs.
const APP_SCHEMAS = ['public', 'opscore_security'];
const REQUIRED_ROLES = ['opscore_runtime', 'opscore_worker', 'opscore_migrator', 'neondb_owner'];
const TENANT_ROLE_NAMES = ['opscore_runtime', 'opscore_worker'];
const CREATE_RESTRICTED_ROLES = ['opscore_runtime', 'opscore_worker', 'opscore_migrator'];

function appFunctionSql() {
  return `
    SELECT n.nspname AS schema_name, p.oid::text AS oid, p.proname AS function_name,
           pg_get_function_identity_arguments(p.oid) AS identity_arguments,
           r.rolname AS owner,
           EXISTS (
             SELECT 1 FROM aclexplode(COALESCE(p.proacl, acldefault('f', p.proowner))) a
             WHERE a.grantee = 0 AND a.privilege_type = 'EXECUTE'
           ) AS public_execute
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    JOIN pg_roles r ON r.oid = p.proowner
    WHERE n.nspname = ANY($1::text[])
      AND r.rolname = 'neondb_owner'
    ORDER BY n.nspname, p.proname, identity_arguments`;
}

function catalogQueries() {
  return {
    version: `SELECT current_setting('server_version_num') AS server_version_num`,
    roles: `SELECT rolname, rolsuper, rolbypassrls, rolcreatedb, rolcreaterole, rolcanlogin, rolinherit
            FROM pg_roles WHERE rolname = ANY($1::text[]) ORDER BY rolname`,
    memberships: `SELECT member.rolname AS member, parent.rolname AS parent,
                         m.admin_option, m.inherit_option, m.set_option
                  FROM pg_auth_members m JOIN pg_roles member ON member.oid=m.member
                  JOIN pg_roles parent ON parent.oid=m.roleid
                  WHERE member.rolname = ANY($1::text[]) OR parent.rolname = ANY($1::text[])
                  ORDER BY member, parent`,
    databasePrivileges: `SELECT r.rolname, has_database_privilege(r.rolname, current_database(), 'CONNECT') AS can_connect,
                         has_database_privilege(r.rolname, current_database(), 'CREATE') AS can_create
                         FROM pg_roles r WHERE r.rolname = ANY($1::text[]) ORDER BY r.rolname`,
    schemaPrivileges: `SELECT r.rolname, has_schema_privilege(r.rolname, 'public', 'USAGE') AS usage,
                       has_schema_privilege(r.rolname, 'public', 'CREATE') AS create
                       FROM pg_roles r WHERE r.rolname = ANY($1::text[]) ORDER BY r.rolname`,
    tenantTables: `SELECT n.nspname AS schema_name, c.relname AS table_name,
                          tc.tenant_columns,
                          c.relrowsecurity AS rls_enabled, c.relforcerowsecurity AS force_rls,
                          pg_get_userbyid(c.relowner) AS owner
                   FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
                   CROSS JOIN LATERAL (
                     SELECT array_agg(a.attname ORDER BY a.attname) AS tenant_columns
                     FROM pg_attribute a
                     WHERE a.attrelid=c.oid AND a.attnum > 0 AND NOT a.attisdropped
                       AND a.attname = ANY(ARRAY['organization_id','tenant_id','tenant_uuid','org_id']::text[])
                   ) tc
                   WHERE c.relkind IN ('r','p')
                     AND n.nspname = ANY(ARRAY['public','opscore_security']::text[])
                     AND cardinality(tc.tenant_columns) > 0
                   ORDER BY n.nspname, c.relname`,
    functionAcl: appFunctionSql()
  };
}

test('section 2 static gates are present and wired fail-closed', () => {
  assert.equal(fs.existsSync(MIGRATION_PATH), true, 'item 26 migration 081 must exist');
  const migration = fs.readFileSync(MIGRATION_PATH, 'utf8');
  assert.match(migration, /REVOKE\s+EXECUTE\s+ON\s+FUNCTION\s+%s\s+FROM\s+PUBLIC/i);
  assert.match(migration, /ALTER\s+DEFAULT\s+PRIVILEGES/i);
  assert.match(migration, /opscore_security|public/);
  const workflow = fs.readFileSync(WORKFLOW_PATH, 'utf8');
  assert.match(workflow, /section2-postgres-live-security\.test\.js/);
  assert.match(workflow, /OPSCORE_SECTION2_REPORT_PATH/);
});

test('section 2 live PostgreSQL catalog, privilege, GUC and PUBLIC EXECUTE gates', async t => {
  if (!DATABASE_URL) {
    t.skip('OPSCORE_SECTION2_DATABASE_URL / OPSCORE_POOL_TEST_DATABASE_URL not set — live PostgreSQL 18 required');
    return;
  }
  const client = new Client({ connectionString: DATABASE_URL, ssl: sslFor(DATABASE_URL) });
  const evidence = {
    schemaVersion: 'opscore.section2.postgres-security.v1',
    generatedAt: new Date().toISOString(),
    database: redact(DATABASE_URL),
    sourceCommit: (() => { try { return require('node:child_process').execFileSync('git', ['rev-parse', 'HEAD'], { cwd: path.resolve(__dirname, '..', '..') }).toString().trim(); } catch { return null; } })(),
    status: 'FAIL',
    checks: []
  };
  try {
    await client.connect();
    const q = catalogQueries();
    const version = (await client.query(q.version)).rows[0];
    assert.ok(Number(version.server_version_num) >= 180000, 'POSTGRES_18_REQUIRED');
    evidence.checks.push({ id: 'postgres-version', status: 'PASS', serverVersionNum: version.server_version_num });

    const roles = (await client.query(q.roles, [REQUIRED_ROLES])).rows;
    assert.deepEqual(roles.map(r => r.rolname).sort(), REQUIRED_ROLES.slice().sort(), 'REQUIRED_ROLES_MISSING');
    const byRole = Object.fromEntries(roles.map(r => [r.rolname, r]));
    for (const name of TENANT_ROLE_NAMES) {
      assert.equal(byRole[name].rolsuper, false, `${name}_SUPERUSER`);
      assert.equal(byRole[name].rolbypassrls, false, `${name}_BYPASSRLS`);
      assert.equal(byRole[name].rolcreatedb, false, `${name}_CREATEDB`);
      assert.equal(byRole[name].rolcreaterole, false, `${name}_CREATEROLE`);
    }
    // In this isolated acceptance cluster, neondb_owner is the migration
    // login and opscore_migrator is a NOLOGIN group role used only for
    // explicit SET ROLE. Do not require a second credential or weaken NOINHERIT.
    assert.equal(byRole.opscore_migrator.rolcanlogin, false, 'MIGRATOR_MUST_NOT_LOGIN_IN_ISOLATED_ACCEPTANCE');
    assert.equal(byRole.opscore_migrator.rolsuper, false, 'MIGRATOR_SUPERUSER');
    assert.equal(byRole.opscore_migrator.rolbypassrls, false, 'MIGRATOR_BYPASSRLS');
    assert.equal(byRole.opscore_migrator.rolcreatedb, false, 'MIGRATOR_CREATEDB');
    assert.equal(byRole.opscore_migrator.rolcreaterole, false, 'MIGRATOR_CREATEROLE');
    evidence.checks.push({ id: 'role-attributes', status: 'PASS', roles });

    const memberships = (await client.query(q.memberships, [REQUIRED_ROLES])).rows;
    for (const row of memberships) {
      if (TENANT_ROLE_NAMES.includes(row.member)) {
        assert.ok(!['neondb_owner', 'opscore_migrator', 'postgres'].includes(row.parent), `UNSAFE_ROLE_MEMBERSHIP:${row.member}:${row.parent}`);
      }
    }
    const migratorMembership = memberships.find(row =>
      row.member === 'opscore_migrator' && row.parent === 'neondb_owner');
    assert.ok(migratorMembership, 'MIGRATOR_OWNER_MEMBERSHIP_REQUIRED');
    assert.equal(migratorMembership.inherit_option, false, 'MIGRATOR_OWNER_INHERIT_MUST_BE_FALSE');
    assert.equal(migratorMembership.set_option, true, 'MIGRATOR_OWNER_SET_ROLE_MUST_BE_TRUE');
    evidence.checks.push({ id: 'role-memberships', status: 'PASS', memberships,
      migratorOwnerMembership: migratorMembership });

    const dbPrivs = (await client.query(q.databasePrivileges, [CREATE_RESTRICTED_ROLES])).rows;
    const schemaPrivs = (await client.query(q.schemaPrivileges, [CREATE_RESTRICTED_ROLES])).rows;
    for (const row of dbPrivs) assert.equal(row.can_create, false, `DATABASE_CREATE_PRIVILEGE:${row.rolname}`);
    for (const row of schemaPrivs) assert.equal(row.create, false, `SCHEMA_CREATE_PRIVILEGE:${row.rolname}`);
    evidence.checks.push({ id: 'effective-create-privileges', status: 'PASS', database: dbPrivs, schema: schemaPrivs });

    const tenantTables = (await client.query(q.tenantTables)).rows;
    assert.ok(tenantTables.length > 0, 'TENANT_TABLE_CATALOG_EMPTY');
    const missingRls = tenantTables.filter(r => !r.rls_enabled || !r.force_rls);
    assert.deepEqual(missingRls, [], 'TENANT_TABLE_FORCE_RLS_GAP');
    evidence.checks.push({ id: 'tenant-table-force-rls', status: 'PASS', count: tenantTables.length, tables: tenantTables });

    const functions = (await client.query(q.functionAcl, [APP_SCHEMAS])).rows;
    const publicExecute = functions.filter(r => r.public_execute);
    assert.deepEqual(publicExecute, [], 'APP_FUNCTION_PUBLIC_EXECUTE_GAP');
    evidence.checks.push({ id: 'app-function-public-execute', status: 'PASS', functionCount: functions.length });

    await client.query('BEGIN');
    await client.query("SELECT set_config('app.tenant_id','section2-tenant-a', true)");
    const inside = (await client.query("SELECT current_setting('app.tenant_id', true) AS tenant_id")).rows[0];
    await client.query('COMMIT');
    const afterCommit = (await client.query("SELECT current_setting('app.tenant_id', true) AS tenant_id")).rows[0];
    assert.equal(inside.tenant_id, 'section2-tenant-a', 'GUC_NOT_VISIBLE_IN_TRANSACTION');
    assert.ok(afterCommit.tenant_id === '' || afterCommit.tenant_id === null, 'GUC_LEAKED_AFTER_COMMIT');
    const reconnect = new Client({ connectionString: DATABASE_URL, ssl: sslFor(DATABASE_URL) });
    await reconnect.connect();
    const fresh = (await reconnect.query("SELECT current_setting('app.tenant_id', true) AS tenant_id, current_setting('app.signed_context_payload', true) AS payload")).rows[0];
    await reconnect.end();
    assert.equal(fresh.tenant_id || '', '');
    assert.equal(fresh.payload || '', '');
    evidence.checks.push({ id: 'transaction-local-guc-and-reconnect', status: 'PASS' });

    evidence.status = 'PASS';
    writeReport(evidence);
  } catch (error) {
    evidence.error = String(error && error.message || error);
    writeReport(evidence);
    throw error;
  } finally {
    await client.end().catch(() => {});
  }
});
