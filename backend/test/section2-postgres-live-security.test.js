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
           r.rolname AS owner, p.prosecdef AS security_definer,
           COALESCE(p.proacl, acldefault('f', p.proowner))::text AS effective_acl,
           EXISTS (
             SELECT 1 FROM aclexplode(COALESCE(p.proacl, acldefault('f', p.proowner))) a
             WHERE a.grantee = 0 AND a.privilege_type = 'EXECUTE'
           ) AS public_execute,
           has_function_privilege('opscore_runtime', p.oid, 'EXECUTE') AS runtime_execute,
           has_function_privilege('opscore_worker', p.oid, 'EXECUTE') AS worker_execute,
           has_function_privilege('opscore_migrator', p.oid, 'EXECUTE') AS migrator_execute
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    JOIN pg_roles r ON r.oid = p.proowner
    WHERE n.nspname = ANY($1::text[])
      AND NOT EXISTS (
        SELECT 1 FROM pg_depend d
        WHERE d.classid = 'pg_proc'::regclass
          AND d.objid = p.oid
          AND d.refclassid = 'pg_extension'::regclass
          AND d.deptype = 'e'
      )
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
    schemaPrivileges: `SELECT r.rolname, n.nspname AS schema_name,
                       has_schema_privilege(r.rolname, n.oid, 'USAGE') AS usage,
                       has_schema_privilege(r.rolname, n.oid, 'CREATE') AS create
                       FROM pg_roles r CROSS JOIN pg_namespace n
                       WHERE r.rolname = ANY($1::text[])
                         AND n.nspname = ANY($2::text[])
                       ORDER BY r.rolname, n.nspname`,
    tenantTables: `SELECT n.nspname AS schema_name, c.relname AS table_name,
                          tc.tenant_columns,
                          c.relrowsecurity AS rls_enabled, c.relforcerowsecurity AS force_rls,
                          pg_get_userbyid(c.relowner) AS owner,
                          COALESCE((SELECT jsonb_agg(jsonb_build_object(
                            'name', pol.polname, 'command', pol.polcmd,
                            'permissive', pol.polpermissive,
                            'roles', ARRAY(SELECT rolname FROM pg_roles WHERE oid = ANY(pol.polroles)),
                            'using', pg_get_expr(pol.polqual, pol.polrelid),
                            'withCheck', pg_get_expr(pol.polwithcheck, pol.polrelid)
                          ) ORDER BY pol.polname) FROM pg_policy pol WHERE pol.polrelid = c.oid), '[]'::jsonb) AS policies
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
    tablePrivileges: `SELECT n.nspname AS schema_name, c.relname AS table_name,
                             pg_get_userbyid(c.relowner) AS owner, roles.role_name,
                             has_table_privilege(roles.role_name, c.oid, 'SELECT') AS can_select,
                             has_table_privilege(roles.role_name, c.oid, 'INSERT') AS can_insert,
                             has_table_privilege(roles.role_name, c.oid, 'UPDATE') AS can_update,
                             has_table_privilege(roles.role_name, c.oid, 'DELETE') AS can_delete,
                             has_table_privilege(roles.role_name, c.oid, 'TRUNCATE') AS can_truncate,
                             has_table_privilege(roles.role_name, c.oid, 'REFERENCES') AS can_references,
                             has_table_privilege(roles.role_name, c.oid, 'TRIGGER') AS can_trigger
                      FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
                      CROSS JOIN unnest($1::text[]) AS roles(role_name)
                      WHERE c.relkind IN ('r','p')
                        AND n.nspname = ANY($2::text[])
                        AND NOT EXISTS (
                          SELECT 1 FROM pg_depend d
                          WHERE d.classid = 'pg_class'::regclass
                            AND d.objid = c.oid
                            AND d.refclassid = 'pg_extension'::regclass
                            AND d.deptype = 'e'
                        )
                      ORDER BY n.nspname, c.relname, roles.role_name`,
    defaultFunctionAcls: `SELECT pg_get_userbyid(d.defaclrole) AS owner,
                                COALESCE(n.nspname, '<all-schemas>') AS schema_name,
                                d.defaclobjtype AS object_type,
                                d.defaclacl::text AS default_acl,
                                EXISTS (
                                  SELECT 1 FROM aclexplode(d.defaclacl) a
                                  WHERE a.grantee = 0 AND a.privilege_type = 'EXECUTE'
                                ) AS public_execute
                         FROM pg_default_acl d
                         LEFT JOIN pg_namespace n ON n.oid=d.defaclnamespace
                         WHERE d.defaclobjtype='f'
                           AND (n.nspname = ANY($1::text[]) OR d.defaclnamespace=0)
                         ORDER BY owner, schema_name`,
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
    const schemaPrivs = (await client.query(q.schemaPrivileges, [CREATE_RESTRICTED_ROLES, APP_SCHEMAS])).rows;
    for (const row of dbPrivs) assert.equal(row.can_create, false, `DATABASE_CREATE_PRIVILEGE:${row.rolname}`);
    for (const row of schemaPrivs) assert.equal(row.create, false, `SCHEMA_CREATE_PRIVILEGE:${row.rolname}`);
    evidence.checks.push({ id: 'effective-create-privileges', status: 'PASS', database: dbPrivs, schema: schemaPrivs });

    const tenantTables = (await client.query(q.tenantTables)).rows;
    assert.ok(tenantTables.length > 0, 'TENANT_TABLE_CATALOG_EMPTY');
    const missingRls = tenantTables.filter(r => !r.rls_enabled || !r.force_rls);
    assert.deepEqual(missingRls, [], 'TENANT_TABLE_FORCE_RLS_GAP');
    evidence.checks.push({ id: 'tenant-table-force-rls', status: 'PASS', count: tenantTables.length, tables: tenantTables });
    const tablesWithoutPolicies = tenantTables.filter(r => !Array.isArray(r.policies) || r.policies.length === 0);
    const missingSignedBoundary = tenantTables.filter(row =>
      !(row.policies || []).some(policy => policy.permissive === false &&
        /opscore_current_tenant\\s*\\(/i.test(String(policy.using || '') + ' ' + String(policy.withCheck || '')))
    );
    const rawGucPolicies = tenantTables.flatMap(row => (row.policies || [])
      .filter(policy => /current_setting\\s*\\(/i.test(String(policy.using || '') + ' ' + String(policy.withCheck || '')))
      .map(policy => ({ schema_name: row.schema_name, table_name: row.table_name, policy: policy.name })));
    const unexpectedTenantTableOwners = [...new Set(tenantTables
      .filter(row => row.owner !== 'neondb_owner')
      .map(row => row.schema_name + '.' + row.table_name + ':' + row.owner))];
    assert.deepEqual(tablesWithoutPolicies, [], 'TENANT_TABLE_POLICY_MISSING');
    assert.deepEqual(missingSignedBoundary, [], 'TENANT_TABLE_SIGNED_RESTRICTIVE_BOUNDARY_MISSING');
    assert.deepEqual(rawGucPolicies, [], 'TENANT_RLS_POLICY_USES_RAW_GUC');
    assert.deepEqual(unexpectedTenantTableOwners, [], 'TENANT_TABLE_OWNER_OUTSIDE_MIGRATION_ROLE');
    evidence.checks.push({
      id: 'tenant-table-policy-inventory',
      status: 'PASS',
      tableCount: tenantTables.length,
      tablesWithoutPolicies: [],
      missingSignedBoundary: [],
      rawGucPolicies: [],
      unexpectedTenantTableOwners: [],
      restrictiveSignedBoundaryCount: tenantTables.reduce((sum, row) => sum +
        (row.policies || []).filter(policy => policy.permissive === false &&
          /opscore_current_tenant\\s*\\(/i.test(String(policy.using || '') + ' ' + String(policy.withCheck || ''))).length, 0),
      policyCount: tenantTables.reduce((sum, row) => sum + (Array.isArray(row.policies) ? row.policies.length : 0), 0)
    });

    const tablePrivileges = (await client.query(q.tablePrivileges, [CREATE_RESTRICTED_ROLES, APP_SCHEMAS])).rows;
    const elevatedTablePrivileges = tablePrivileges.filter(r =>
      ['opscore_runtime', 'opscore_worker'].includes(r.role_name) &&
      (r.can_truncate || r.can_references || r.can_trigger)
    );
    const elevatedTableOwners = [...new Set(tablePrivileges
      .filter(r => ['opscore_runtime', 'opscore_worker', 'opscore_migrator'].includes(r.owner))
      .map(r => r.schema_name + '.' + r.table_name + ':' + r.owner))];
    assert.deepEqual(elevatedTablePrivileges, [], 'APP_RUNTIME_OR_WORKER_HAS_ELEVATED_TABLE_PRIVILEGES');
    assert.deepEqual(elevatedTableOwners, [], 'APP_RUNTIME_OR_WORKER_OR_MIGRATOR_OWNS_TABLES');
    evidence.checks.push({
      id: 'effective-application-table-privileges',
      status: 'PASS',
      applicationTableCount: new Set(tablePrivileges.map(r => r.schema_name + '.' + r.table_name)).size,
      roleEntries: tablePrivileges.length,
      elevatedEntries: elevatedTablePrivileges.length,
      restrictedRoleOwners: elevatedTableOwners,
      tablePrivilegeMatrix: tablePrivileges
    });

    const functions = (await client.query(q.functionAcl, [APP_SCHEMAS])).rows;
    const publicExecute = functions.filter(r => r.public_execute);
    assert.deepEqual(publicExecute, [], 'APP_FUNCTION_PUBLIC_EXECUTE_GAP');
    evidence.checks.push({
      id: 'app-function-public-execute',
      status: 'PASS',
      functionCount: functions.length,
      owners: [...new Set(functions.map(r => r.owner))].sort(),
      functions
    });
    const defaultFunctionAcls = (await client.query(q.defaultFunctionAcls, [APP_SCHEMAS])).rows;
    const functionOwners = [...new Set(functions.map(r => r.owner))].sort();
    const defaultPublicExecute = defaultFunctionAcls.filter(r => r.public_execute);
    const missingDefaultAclOwners = functionOwners.filter(owner =>
      !defaultFunctionAcls.some(r => r.owner === owner && r.object_type === 'f' && r.schema_name === '<all-schemas>')
    );
    evidence.checks.push({
      id: 'default-function-privileges',
      status: defaultPublicExecute.length === 0 && missingDefaultAclOwners.length === 0 ? 'PASS' : 'FAIL',
      owners: functionOwners,
      entries: defaultFunctionAcls,
      publicExecuteEntries: defaultPublicExecute,
      missingDefaultAclOwners
    });
    assert.deepEqual(defaultPublicExecute, [], 'DEFAULT_FUNCTION_PUBLIC_EXECUTE_REMAINS');
    assert.deepEqual(missingDefaultAclOwners, [], 'DEFAULT_FUNCTION_ACL_MISSING_FOR_APPLICATION_OWNER');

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
