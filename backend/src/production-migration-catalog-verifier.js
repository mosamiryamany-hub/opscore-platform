'use strict';

const {
  FORWARD_REPAIR_079_SHA256,
  FORWARD_REPAIR_080_SHA256,
  LEGACY_CHECKSUM_RECONCILIATIONS
} = require('./postgres-migration-plan');

const APP_ROLE_OPTIONAL_MIGRATIONS = Object.freeze([
  '023_contextual_sync_and_rls.sql',
  '043_work_order_context_privileged_definer.sql',
  '044_system_tables_rls.sql',
  '046_migration_ledger_access_lockdown.sql',
  '047_control_plane_runtime_privileges.sql',
  '048_system_table_app_grants.sql',
  '049_app_role_table_privileges.sql',
  '050_app_role_schema_create.sql',
  '051_revoke_runtime_role_ddl_privileges.sql',
  '061_operational_autopilot_tenant_persistence.sql'
]);

const FORWARD_REPAIR_079_MIGRATIONS = Object.freeze([
  '071_signed_rls_context_all_access_modes.sql',
  '075_signed_rls_spatial_viewport_query.sql',
  '078_security_definer_execute_and_search_path_closure.sql'
]);

const ROLE_NAMES = Object.freeze([
  'opscore_app', 'opscore_runtime', 'opscore_worker',
  'opscore_auth_definer', 'neondb_owner'
]);

const TABLE_NAMES = Object.freeze([
  'sync_blocks', 'operational_event_receipts', 'evidence_uploads', 'evidence_upload_chunks',
  'work_orders', 'appointments', 'schema_migrations',
  'feature_flags', 'safe_mode_states', 'control_plane_runs',
  'firewall_rate_buckets', 'login_throttle', 'worker_guard_system_events',
  'decision_replays', 'incident_replays', 'decision_memory', 'autopilot_proposals',
  'spatial_features', 'spatial_ref_sys'
]);

async function readProductionMigrationCatalog(client) {
  const [roles, tables, columns, indexes, policies, functions, privileges, defaultPrivileges, databasePrivileges, constraints] = await Promise.all([
    client.query(`
      SELECT r.rolname, r.rolcanlogin, r.rolsuper, r.rolbypassrls,
             r.rolcreatedb, r.rolcreaterole, r.rolinherit,
             COALESCE(memberships.outgoing_membership_count, 0)::integer AS outgoing_membership_count,
             COALESCE(memberships.unexpected_memberships, ARRAY[]::text[]) AS unexpected_memberships
      FROM pg_catalog.pg_roles r
      LEFT JOIN LATERAL (
        SELECT count(*)::integer AS outgoing_membership_count,
               COALESCE(
                 array_agg(granted.rolname::text ORDER BY granted.rolname::text)
                   FILTER (WHERE granted.rolname <> 'neon_superuser'),
                 ARRAY[]::text[]
               ) AS unexpected_memberships
        FROM pg_catalog.pg_auth_members membership
        JOIN pg_catalog.pg_roles granted ON granted.oid = membership.roleid
        WHERE membership.member = r.oid
      ) memberships ON true
      WHERE r.rolname = ANY($1::name[])
      ORDER BY r.rolname
    `, [ROLE_NAMES]),
    client.query(`
      SELECT c.relname AS table_name,
             c.relrowsecurity AS rls_enabled,
             c.relforcerowsecurity AS force_rls,
             c.relkind AS relation_kind,
             pg_catalog.pg_get_userbyid(c.relowner) AS owner_role
      FROM pg_catalog.pg_class c
      JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public'
        AND c.relkind IN ('r', 'p')
        AND c.relname = ANY($1::text[])
      ORDER BY c.relname
    `, [TABLE_NAMES]),
    client.query(`
      SELECT c.relname AS table_name,
             a.attname AS column_name,
             pg_catalog.format_type(a.atttypid, a.atttypmod) AS column_type,
             a.attnotnull AS not_null,
             pg_catalog.pg_get_expr(d.adbin, d.adrelid) AS default_expression
      FROM pg_catalog.pg_class c
      JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
      JOIN pg_catalog.pg_attribute a ON a.attrelid = c.oid
      LEFT JOIN pg_catalog.pg_attrdef d ON d.adrelid = c.oid AND d.adnum = a.attnum
      WHERE n.nspname = 'public'
        AND c.relkind IN ('r', 'p')
        AND c.relname = ANY($1::text[])
        AND a.attnum > 0
        AND NOT a.attisdropped
      ORDER BY c.relname, a.attnum
    `, [TABLE_NAMES]),
    client.query(`
      SELECT t.relname AS table_name,
             i.relname AS index_name,
             ix.indisunique AS is_unique,
             ix.indisvalid AS is_valid,
             pg_catalog.pg_get_indexdef(ix.indexrelid) AS definition
      FROM pg_catalog.pg_index ix
      JOIN pg_catalog.pg_class t ON t.oid = ix.indrelid
      JOIN pg_catalog.pg_class i ON i.oid = ix.indexrelid
      JOIN pg_catalog.pg_namespace n ON n.oid = t.relnamespace
      WHERE n.nspname = 'public'
        AND t.relname = ANY($1::text[])
      ORDER BY t.relname, i.relname
    `, [TABLE_NAMES]),
    client.query(`
      SELECT tablename AS table_name, policyname AS policy_name, permissive,
             roles, cmd, qual, with_check
      FROM pg_catalog.pg_policies
      WHERE schemaname = 'public'
        AND tablename = ANY($1::text[])
      ORDER BY tablename, policyname
    `, [TABLE_NAMES]),
    client.query(`
      SELECT n.nspname AS schema_name,
             p.proname AS function_name,
             pg_catalog.oidvectortypes(p.proargtypes) AS identity_args,
             p.prosecdef AS security_definer,
             pg_catalog.pg_get_userbyid(p.proowner) AS owner_role,
             pg_catalog.pg_get_functiondef(p.oid) AS function_definition,
             COALESCE(p.proconfig, ARRAY[]::text[]) AS function_config,
             CASE WHEN EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'opscore_runtime')
               THEN pg_catalog.has_function_privilege('opscore_runtime', p.oid, 'EXECUTE')
               ELSE false END AS runtime_execute,
             CASE WHEN EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'opscore_worker')
               THEN pg_catalog.has_function_privilege('opscore_worker', p.oid, 'EXECUTE')
               ELSE false END AS worker_execute,
             CASE WHEN EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'opscore_auth_definer')
               THEN pg_catalog.has_function_privilege('opscore_auth_definer', p.oid, 'EXECUTE')
               ELSE false END AS auth_definer_execute,
             EXISTS (
               SELECT 1
               FROM pg_catalog.aclexplode(COALESCE(p.proacl, pg_catalog.acldefault('f', p.proowner))) acl
               WHERE acl.grantee = 0 AND acl.privilege_type = 'EXECUTE'
             ) AS public_execute
      FROM pg_catalog.pg_proc p
      JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
      WHERE (n.nspname = 'public' AND p.proname = ANY($1::text[]))
         OR (n.nspname = 'opscore_security' AND p.proname = ANY($2::text[]))
      ORDER BY n.nspname, p.proname, pg_catalog.oidvectortypes(p.proargtypes)
    `, [
      ['opscore_is_privileged', 'opscore_current_tenant', 'opscore_current_user', 'opscore_access_mode'],
      ['verified_rls_context', 'spatial_features_in_viewport']
    ]),
    client.query(`
      SELECT c.relname AS table_name,
             CASE WHEN EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'opscore_runtime')
               THEN pg_catalog.has_table_privilege('opscore_runtime', c.oid, 'SELECT') ELSE false END AS runtime_select,
             CASE WHEN EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'opscore_runtime')
               THEN pg_catalog.has_table_privilege('opscore_runtime', c.oid, 'INSERT') ELSE false END AS runtime_insert,
             CASE WHEN EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'opscore_runtime')
               THEN pg_catalog.has_table_privilege('opscore_runtime', c.oid, 'UPDATE') ELSE false END AS runtime_update,
             CASE WHEN EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'opscore_runtime')
               THEN pg_catalog.has_table_privilege('opscore_runtime', c.oid, 'DELETE') ELSE false END AS runtime_delete,
             CASE WHEN EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'opscore_runtime')
               THEN pg_catalog.has_table_privilege('opscore_runtime', c.oid, 'TRUNCATE') ELSE false END AS runtime_truncate,
             CASE WHEN EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'opscore_auth_definer')
               THEN pg_catalog.has_table_privilege('opscore_auth_definer', c.oid, 'SELECT') ELSE false END AS auth_definer_select
      FROM pg_catalog.pg_class c
      JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public'
        AND c.relkind IN ('r', 'p')
        AND c.relname = ANY($1::text[])
      ORDER BY c.relname
    `, [TABLE_NAMES]),
    client.query(`
      SELECT CASE d.defaclobjtype WHEN 'r' THEN 'table' WHEN 'S' THEN 'sequence' ELSE d.defaclobjtype::text END AS object_type,
             acl.privilege_type
      FROM pg_catalog.pg_default_acl d
      JOIN pg_catalog.pg_roles owner_role ON owner_role.oid = d.defaclrole
      JOIN pg_catalog.pg_namespace n ON n.oid = d.defaclnamespace
      CROSS JOIN LATERAL pg_catalog.aclexplode(d.defaclacl) acl
      JOIN pg_catalog.pg_roles grantee ON grantee.oid = acl.grantee
      WHERE owner_role.rolname = 'neondb_owner'
        AND n.nspname = 'public'
        AND grantee.rolname = 'opscore_runtime'
      ORDER BY object_type, acl.privilege_type
    `),
    client.query(`
      SELECT
        CASE WHEN EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'opscore_runtime')
          THEN pg_catalog.has_database_privilege('opscore_runtime', pg_catalog.current_database(), 'CREATE')
          ELSE true END AS runtime_can_create_database,
        CASE WHEN EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'opscore_runtime')
          THEN pg_catalog.has_schema_privilege('opscore_runtime', 'public', 'CREATE')
          ELSE true END AS runtime_can_create_schema
    `),
    client.query(`
      SELECT c.relname AS table_name,
             con.conname AS constraint_name,
             con.contype AS constraint_type,
             pg_catalog.pg_get_constraintdef(con.oid) AS definition
      FROM pg_catalog.pg_constraint con
      LEFT JOIN pg_catalog.pg_class c ON c.oid = con.conrelid
      LEFT JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
      WHERE con.conname = 'sync_events_operation_check'
         OR (n.nspname = 'public' AND c.relname = ANY($1::text[]))
      ORDER BY c.relname, con.conname
    `, [TABLE_NAMES])
  ]);

  return {
    roles: roles.rows,
    tables: tables.rows,
    columns: columns.rows,
    indexes: indexes.rows,
    policies: policies.rows,
    functions: functions.rows,
    privileges: privileges.rows,
    defaultPrivileges: defaultPrivileges.rows,
    databasePrivileges: databasePrivileges.rows[0] || {},
    constraints: constraints.rows
  };
}

function asNames(value) {
  if (Array.isArray(value)) return value.map(item => String(item).toLowerCase());
  const raw = String(value || '').trim();
  if (raw.startsWith('{') && raw.endsWith('}')) {
    return raw.slice(1, -1).split(',').map(item => item.replace(/^"|"$/g, '').toLowerCase()).filter(Boolean);
  }
  return raw ? [raw.toLowerCase()] : [];
}

function includesText(value, fragment) {
  return String(value || '').toLowerCase().includes(String(fragment || '').toLowerCase());
}

function exactMigrationRecorded(sourceMap, ledgerMap, filename, expectedSha) {
  const source = sourceMap.get(filename);
  const ledger = ledgerMap.get(filename);
  if (!source || !ledger) return false;
  if (expectedSha && source.sha256 !== expectedSha) return false;
  return String(source.sha256).toLowerCase() === String(ledger.sha256).toLowerCase();
}

function tableRow(catalog, name) {
  return (catalog.tables || []).find(row => row.table_name === name) || null;
}

function policyRow(catalog, tableName, policyName) {
  return (catalog.policies || []).find(row => row.table_name === tableName && row.policy_name === policyName) || null;
}

function privilegeRow(catalog, tableName) {
  return (catalog.privileges || []).find(row => row.table_name === tableName) || null;
}

function columnTypeMatches(actualType, expectedType) {
  const actual = String(actualType || '').toLowerCase();
  const expected = String(expectedType || '').toLowerCase();
  if (actual === expected) return true;
  // Production Primary still records some early timeline columns as text while later
  // source migrations describe timestamptz. Accept either representation for the
  // known legacy checksum reconciliation path; nullability still must match.
  if (expected === 'timestamp with time zone' && (actual === 'text' || actual === 'timestamp without time zone')) {
    return true;
  }
  return false;
}

function hasRequiredColumns(catalog, tableName, requiredColumns) {
  const columns = catalog.columns || [];
  return Object.entries(requiredColumns).every(([name, expected]) => {
    const row = columns.find(item => item.table_name === tableName && item.column_name === name);
    return Boolean(row &&
      columnTypeMatches(row.column_type, expected.type) &&
      row.not_null === expected.notNull);
  });
}

function hasRequiredIndex(catalog, indexName, { unique = false, fragments = [] } = {}) {
  const row = (catalog.indexes || []).find(item => item.index_name === indexName);
  return Boolean(row && row.is_valid === true &&
    (!unique || row.is_unique === true) &&
    fragments.every(fragment => includesText(row.definition, fragment)));
}

function hasConstraint(catalog, tableName, constraintName, fragments = []) {
  const row = (catalog.constraints || []).find(item =>
    item.table_name === tableName && item.constraint_name === constraintName
  );
  return Boolean(row && fragments.every(fragment => includesText(row.definition, fragment)));
}

function functionRow(catalog, schemaName, functionName, identityArgs) {
  return (catalog.functions || []).find(row =>
    row.schema_name === schemaName &&
    row.function_name === functionName &&
    (identityArgs === undefined || String(row.identity_args || '') === identityArgs)
  ) || null;
}

function addCheck(checks, name, passed) {
  checks.push({ name, status: passed === true ? 'PASS' : 'NOT_VERIFIED' });
}

function hasRls(catalog, name) {
  const row = tableRow(catalog, name);
  return Boolean(row && row.rls_enabled === true && row.force_rls === true);
}

function legacyAppRoleLockedDown(role) {
  if (!role) return true;
  const unexpected = Array.isArray(role.unexpected_memberships)
    ? role.unexpected_memberships
    : [];
  return role.rolcanlogin === false &&
    role.rolsuper === false &&
    role.rolbypassrls === false &&
    role.rolcreatedb === false &&
    role.rolcreaterole === false &&
    role.rolinherit === false &&
    Number(role.outgoing_membership_count || 0) <= 1 &&
    unexpected.length === 0;
}

function roleOkay(role) {
  return Boolean(role &&
    role.rolcanlogin === true &&
    role.rolsuper === false &&
    role.rolbypassrls === false &&
    role.rolcreatedb === false &&
    role.rolcreaterole === false);
}

function hasRuntimePolicy(catalog, tableName, policyName, { command, requiredText = [] } = {}) {
  const policy = policyRow(catalog, tableName, policyName);
  if (!policy) return false;
  if (!asNames(policy.roles).includes('opscore_runtime')) return false;
  if (command && String(policy.cmd).toUpperCase() !== command) return false;
  return requiredText.every(fragment =>
    includesText(policy.qual, fragment) && includesText(policy.with_check, fragment)
  );
}

function tablePrivilegeSet(row, expected) {
  if (!row) return false;
  return ['select', 'insert', 'update', 'delete', 'truncate'].every(privilege =>
    row['runtime_' + privilege] === expected.includes(privilege)
  );
}

function verifyLegacyMigrationCatalog(sourceMigrations, ledgerRows, catalog) {
  const sourceMap = new Map((sourceMigrations || []).map(row => [row.filename, row]));
  const ledgerMap = new Map((ledgerRows || []).map(row => [row.filename, row]));
  const checkedCatalog = catalog || {};
  const verifiedLegacyMigrations = [];
  const verifiers = {};

  function finishVerifier(name, filenames, checks) {
    const pass = checks.length > 0 && checks.every(check => check.status === 'PASS');
    if (pass) verifiedLegacyMigrations.push(...filenames);
    verifiers[name] = {
      status: pass ? 'PASS' : 'NOT_VERIFIED',
      migrations: filenames,
      checks
    };
  }

  const appChecks = [];
  const appRole = checkedCatalog.roles?.find(row => row.rolname === 'opscore_app');
  const runtimeRole = checkedCatalog.roles?.find(row => row.rolname === 'opscore_runtime');
  addCheck(appChecks, 'exact-059-runtime-alignment-ledger', exactMigrationRecorded(sourceMap, ledgerMap, '059_runtime_system_table_policy_and_privilege_alignment.sql'));
  addCheck(appChecks, 'exact-068-legacy-role-lockdown-ledger', exactMigrationRecorded(sourceMap, ledgerMap, '068_opscore_app_role_privilege_lockdown.sql'));
  addCheck(appChecks, 'exact-062-autopilot-privilege-hardening-ledger', exactMigrationRecorded(sourceMap, ledgerMap, '062_autopilot_table_privilege_minimization.sql'));
  addCheck(appChecks, 'exact-064-signed-work-order-policy-ledger', exactMigrationRecorded(sourceMap, ledgerMap, '064_signed_tenant_context_work_orders_routing.sql'));
  addCheck(appChecks, 'exact-065-signed-evidence-chunks-policy-ledger', exactMigrationRecorded(sourceMap, ledgerMap, '065_signed_tenant_context_evidence_upload_chunks.sql'));
  addCheck(appChecks, 'exact-067-policy-accessor-alignment-ledger', exactMigrationRecorded(sourceMap, ledgerMap, '067_signed_tenant_context_rls_policy_accessor_alignment.sql'));
  addCheck(appChecks, 'legacy-opscore-app-role-absent-or-inert', legacyAppRoleLockedDown(appRole));
  addCheck(appChecks, 'runtime-role-non-bypass-login', roleOkay(runtimeRole));

  for (const tableName of ['firewall_rate_buckets', 'login_throttle', 'worker_guard_system_events']) {
    addCheck(appChecks, 'force-rls-' + tableName, hasRls(checkedCatalog, tableName));
    addCheck(appChecks, 'runtime-system-policy-' + tableName,
      hasRuntimePolicy(checkedCatalog, tableName, 'opscore_system_table_guard', {
        command: 'ALL',
        requiredText: ['true']
      }));
  }

  for (const tableName of ['work_orders', 'appointments']) {
    addCheck(appChecks, 'force-rls-' + tableName, hasRls(checkedCatalog, tableName));
  }

  const workOrderPolicy = policyRow(checkedCatalog, 'work_orders', 'opscore_work_order_context');
  addCheck(appChecks, 'signed-work-order-context-policy', Boolean(workOrderPolicy &&
    String(workOrderPolicy.permissive).toUpperCase() === 'RESTRICTIVE' &&
    String(workOrderPolicy.cmd).toUpperCase() === 'ALL' &&
    asNames(workOrderPolicy.roles).includes('public') &&
    includesText(workOrderPolicy.qual, 'opscore_current_tenant') &&
    includesText(workOrderPolicy.qual, 'opscore_is_privileged') &&
    includesText(workOrderPolicy.qual, 'opscore_current_user') &&
    includesText(workOrderPolicy.with_check, 'opscore_current_tenant') &&
    !includesText(workOrderPolicy.qual, 'current_setting') &&
    !includesText(workOrderPolicy.with_check, 'current_setting')));

  const appointmentPolicy = policyRow(checkedCatalog, 'appointments', 'opscore_appointment_context');
  addCheck(appChecks, 'tenant-appointment-context-policy', Boolean(appointmentPolicy &&
    String(appointmentPolicy.permissive).toUpperCase() === 'RESTRICTIVE' &&
    String(appointmentPolicy.cmd).toUpperCase() === 'ALL' &&
    includesText(appointmentPolicy.qual, 'opscore_current_tenant') &&
    includesText(appointmentPolicy.qual, 'opscore_current_user') &&
    includesText(appointmentPolicy.with_check, 'opscore_current_tenant') &&
    !includesText(appointmentPolicy.qual, 'current_setting') &&
    !includesText(appointmentPolicy.with_check, 'current_setting')));

  for (const tableName of ['sync_blocks', 'operational_event_receipts']) {
    addCheck(appChecks, 'force-rls-' + tableName, hasRls(checkedCatalog, tableName));
    const policy = policyRow(checkedCatalog, tableName, 'opscore_tenant_isolation');
    addCheck(appChecks, 'tenant-policy-' + tableName, Boolean(policy &&
      includesText(policy.qual, 'opscore_current_tenant') &&
      includesText(policy.with_check, 'opscore_current_tenant') &&
      !includesText(policy.qual, 'current_setting') &&
      !includesText(policy.with_check, 'current_setting')));
  }

  addCheck(appChecks, 'evidence_upload_chunks-present-and-force-rls',
    Boolean(tableRow(checkedCatalog, 'evidence_upload_chunks') && hasRls(checkedCatalog, 'evidence_upload_chunks')));
  addCheck(appChecks, 'evidence_uploads-parent-force-rls', hasRls(checkedCatalog, 'evidence_uploads'));
  const evidenceParentPolicy = policyRow(checkedCatalog, 'evidence_uploads', 'opscore_tenant_boundary_guard');
  addCheck(appChecks, 'evidence_uploads-parent-tenant-policy', Boolean(evidenceParentPolicy &&
    String(evidenceParentPolicy.permissive).toUpperCase() === 'RESTRICTIVE' &&
    includesText(evidenceParentPolicy.qual, 'opscore_current_tenant') &&
    includesText(evidenceParentPolicy.with_check, 'opscore_current_tenant') &&
    !includesText(evidenceParentPolicy.qual, 'current_setting') &&
    !includesText(evidenceParentPolicy.with_check, 'current_setting')));

  const signedChunksPolicy = policyRow(checkedCatalog, 'evidence_upload_chunks', 'opscore_evidence_upload_chunks_signed_tenant');
  const signedChunksGuard = policyRow(checkedCatalog, 'evidence_upload_chunks', 'opscore_evidence_upload_chunks_signed_guard');
  addCheck(appChecks, 'evidence_upload_chunks-permissive-signed-tenant-policy', Boolean(signedChunksPolicy &&
    String(signedChunksPolicy.permissive).toUpperCase() === 'PERMISSIVE' &&
    String(signedChunksPolicy.cmd).toUpperCase() === 'ALL' &&
    asNames(signedChunksPolicy.roles).includes('public') &&
    includesText(signedChunksPolicy.qual, 'opscore_current_tenant') &&
    includesText(signedChunksPolicy.with_check, 'opscore_current_tenant') &&
    !includesText(signedChunksPolicy.qual, 'current_setting') &&
    !includesText(signedChunksPolicy.with_check, 'current_setting')));
  addCheck(appChecks, 'evidence_upload_chunks-restrictive-signed-guard-policy', Boolean(signedChunksGuard &&
    String(signedChunksGuard.permissive).toUpperCase() === 'RESTRICTIVE' &&
    String(signedChunksGuard.cmd).toUpperCase() === 'ALL' &&
    asNames(signedChunksGuard.roles).includes('public') &&
    includesText(signedChunksGuard.qual, 'opscore_current_tenant') &&
    includesText(signedChunksGuard.with_check, 'opscore_current_tenant') &&
    !includesText(signedChunksGuard.qual, 'current_setting') &&
    !includesText(signedChunksGuard.with_check, 'current_setting')));
  addCheck(appChecks, 'evidence_upload_chunks-legacy-policies-absent', Boolean(
    !policyRow(checkedCatalog, 'evidence_upload_chunks', 'opscore_tenant_permissive') &&
    !policyRow(checkedCatalog, 'evidence_upload_chunks', 'opscore_evidence_upload_chunks_tenant')
  ));

  addCheck(appChecks, 'force-rls-schema_migrations', hasRls(checkedCatalog, 'schema_migrations'));
  const ledgerPolicy = policyRow(checkedCatalog, 'schema_migrations', 'opscore_schema_migrations_owner_only');
  addCheck(appChecks, 'owner-only-schema_migrations-policy', Boolean(ledgerPolicy &&
    asNames(ledgerPolicy.roles).includes('neondb_owner') &&
    !asNames(ledgerPolicy.roles).includes('opscore_runtime')));
  const ledgerPrivileges = privilegeRow(checkedCatalog, 'schema_migrations');
  addCheck(appChecks, 'schema_migrations-runtime-unreadable', Boolean(ledgerPrivileges &&
    ['select', 'insert', 'update', 'delete', 'truncate'].every(key =>
      ledgerPrivileges['runtime_' + key] === false
    )));

  for (const tableName of ['feature_flags', 'safe_mode_states', 'control_plane_runs']) {
    const row = privilegeRow(checkedCatalog, tableName);
    const expected = tableName === 'control_plane_runs' ? ['insert'] : ['select', 'insert', 'update'];
    addCheck(appChecks, 'runtime-control-plane-privileges-' + tableName, Boolean(row &&
      ['select', 'insert', 'update', 'delete', 'truncate'].every(key =>
        row['runtime_' + key] === expected.includes(key)
      )));
  }

  for (const tableName of ['login_throttle', 'firewall_rate_buckets']) {
    addCheck(appChecks, 'runtime-system-dml-' + tableName,
      tablePrivilegeSet(privilegeRow(checkedCatalog, tableName), ['select', 'insert', 'update', 'delete']));
  }
  addCheck(appChecks, 'runtime-worker-system-events-append-only',
    tablePrivilegeSet(privilegeRow(checkedCatalog, 'worker_guard_system_events'), ['insert']));
  const spatialRefPrivileges = privilegeRow(checkedCatalog, 'spatial_ref_sys');
  addCheck(appChecks, 'runtime-spatial-reference-read-only', Boolean(spatialRefPrivileges &&
    spatialRefPrivileges.runtime_select === true &&
    ['insert', 'update', 'delete', 'truncate'].every(key => spatialRefPrivileges['runtime_' + key] === false)));

  for (const tableName of ['incident_replays', 'decision_memory', 'autopilot_proposals']) {
    addCheck(appChecks, 'force-rls-' + tableName, hasRls(checkedCatalog, tableName));
    const permissivePolicy = policyRow(checkedCatalog, tableName, 'opscore_tenant_permissive');
    const restrictivePolicy = policyRow(checkedCatalog, tableName, 'opscore_tenant_boundary_guard');
    const safeTenantPredicate = policy => Boolean(policy &&
      String(policy.cmd).toUpperCase() === 'ALL' &&
      asNames(policy.roles).includes('public') &&
      includesText(policy.qual, 'organization_id') &&
      includesText(policy.qual, 'opscore_current_tenant') &&
      includesText(policy.qual, 'opscore_access_mode') &&
      includesText(policy.qual, 'system') &&
      includesText(policy.qual, 'backoffice') &&
      includesText(policy.with_check, 'organization_id') &&
      includesText(policy.with_check, 'opscore_current_tenant') &&
      includesText(policy.with_check, 'opscore_access_mode') &&
      includesText(policy.with_check, 'system') &&
      includesText(policy.with_check, 'backoffice') &&
      !includesText(policy.qual, 'current_setting') &&
      !includesText(policy.with_check, 'current_setting'));
    addCheck(appChecks, 'dual-tenant-policies-' + tableName, Boolean(
      permissivePolicy &&
      String(permissivePolicy.permissive).toUpperCase() === 'PERMISSIVE' &&
      restrictivePolicy &&
      String(restrictivePolicy.permissive).toUpperCase() === 'RESTRICTIVE' &&
      safeTenantPredicate(permissivePolicy) &&
      safeTenantPredicate(restrictivePolicy)
    ));
  }

  const requiredColumns = {
    sync_blocks: {
      id: {type:'text',notNull:true},
      organization_id: {type:'text',notNull:true},
      actor_user_id: {type:'text',notNull:true},
      block_id: {type:'text',notNull:true},
      block_hash: {type:'text',notNull:true},
      event_count: {type:'bigint',notNull:true},
      first_client_event_id: {type:'text',notNull:false},
      last_client_event_id: {type:'text',notNull:false},
      received_at: {type:'timestamp with time zone',notNull:true}
    },
    operational_event_receipts: {
      id: {type:'text',notNull:true},
      organization_id: {type:'text',notNull:true},
      event_key: {type:'text',notNull:true},
      event_type: {type:'text',notNull:true},
      aggregate_type: {type:'text',notNull:true},
      aggregate_id: {type:'text',notNull:true},
      payload_json: {type:'text',notNull:true},
      event_sha256: {type:'text',notNull:true},
      observed_at: {type:'timestamp with time zone',notNull:true}
    },
    decision_replays: {
      id: {type:'text',notNull:true},
      organization_id: {type:'text',notNull:true}
    },
    incident_replays: {
      id: {type:'text',notNull:true},
      organization_id: {type:'text',notNull:true},
      incident_ref: {type:'text',notNull:true},
      from_at: {type:'text',notNull:true},
      to_at: {type:'text',notNull:true},
      timeline_json: {type:'text',notNull:true},
      timeline_sha256: {type:'text',notNull:true},
      created_by: {type:'text',notNull:true},
      created_at: {type:'text',notNull:true}
    },
    decision_memory: {
      id: {type:'text',notNull:true},
      organization_id: {type:'text',notNull:true},
      decision_id: {type:'text',notNull:true},
      learning_key: {type:'text',notNull:true},
      summary: {type:'text',notNull:true},
      success: {type:'integer',notNull:true},
      confidence: {type:'real',notNull:true},
      created_by: {type:'text',notNull:true},
      created_at: {type:'text',notNull:true}
    },
    autopilot_proposals: {
      id: {type:'text',notNull:true},
      organization_id: {type:'text',notNull:true},
      incident_ref: {type:'text',notNull:false},
      action_type: {type:'text',notNull:true},
      target_json: {type:'text',notNull:true},
      reasons_json: {type:'text',notNull:true},
      risk: {type:'text',notNull:true},
      approval_required: {type:'integer',notNull:true},
      status: {type:'text',notNull:true},
      proposal_json: {type:'text',notNull:true},
      proposal_sha256: {type:'text',notNull:true},
      created_by: {type:'text',notNull:true},
      approved_by: {type:'text',notNull:false},
      approved_at: {type:'text',notNull:false},
      executed_by: {type:'text',notNull:false},
      executed_at: {type:'text',notNull:false},
      created_at: {type:'text',notNull:true}
    }
  };
  for (const [tableName, columns] of Object.entries(requiredColumns)) {
    addCheck(appChecks, 'catalog-columns-' + tableName, hasRequiredColumns(checkedCatalog, tableName, columns));
  }

  for (const [indexName, tableName, unique, fragments] of [
    ['idx_sync_blocks_org_actor_received','sync_blocks',false,['organization_id','actor_user_id','received_at']],
    ['idx_operational_event_receipts_org_observed','operational_event_receipts',false,['organization_id','observed_at']],
    ['idx_decision_replays_id_org_uq','decision_replays',true,['id','organization_id']],
    ['idx_incident_replays_org_created','incident_replays',false,['organization_id','created_at']],
    ['idx_decision_memory_org_key','decision_memory',false,['organization_id','learning_key','created_at']],
    ['idx_autopilot_org_status','autopilot_proposals',false,['organization_id','status','created_at']]
  ]) {
    addCheck(appChecks, 'catalog-index-' + indexName,
      hasRequiredIndex(checkedCatalog, indexName, {unique,fragments}));
  }

  for (const [tableName, constraintName, fragments] of [
    ['sync_blocks','sync_blocks_organization_id_actor_user_id_block_id_key',['UNIQUE','organization_id','actor_user_id','block_id']],
    ['operational_event_receipts','operational_event_receipts_organization_id_event_key_key',['UNIQUE','organization_id','event_key']],
    ['incident_replays','incident_replays_timeline_sha256_check',['timeline_sha256','~']],
    ['decision_memory','decision_memory_success_check',['success','0','1']],
    ['decision_memory','decision_memory_confidence_check',['confidence','0','1']],
    ['decision_memory','decision_memory_tenant_decision_fkey',['decision_id','organization_id','decision_replays']],
    ['decision_memory','decision_memory_tenant_decision_learning_uq',['UNIQUE','organization_id','decision_id','learning_key']],
    ['autopilot_proposals','autopilot_proposals_risk_check',['risk','low','medium','high','critical']],
    ['autopilot_proposals','autopilot_proposals_approval_required_check',['approval_required','0','1']],
    ['autopilot_proposals','autopilot_proposals_status_check',['status','pending','approved','rejected','executed','expired']],
    ['autopilot_proposals','autopilot_proposals_proposal_sha256_check',['proposal_sha256','~']]
  ]) {
    addCheck(appChecks, 'catalog-constraint-' + constraintName,
      hasConstraint(checkedCatalog, tableName, constraintName, fragments));
  }

  for (const [name, row, expected] of [
    ['incident_replays', privilegeRow(checkedCatalog, 'incident_replays'), ['select', 'insert']],
    ['decision_memory', privilegeRow(checkedCatalog, 'decision_memory'), ['select', 'insert']],
    ['autopilot_proposals', privilegeRow(checkedCatalog, 'autopilot_proposals'), ['select', 'insert', 'update']]
  ]) {
    addCheck(appChecks, 'least-privilege-' + name, Boolean(row &&
      ['select', 'insert', 'update', 'delete', 'truncate'].every(key =>
        row['runtime_' + key] === expected.includes(key)
      )));
  }

  addCheck(appChecks, 'runtime-database-and-schema-ddl-denied', Boolean(
    checkedCatalog.databasePrivileges &&
    checkedCatalog.databasePrivileges.runtime_can_create_database === false &&
    checkedCatalog.databasePrivileges.runtime_can_create_schema === false
  ));

  const defaultPrivileges = checkedCatalog.defaultPrivileges || [];
  addCheck(appChecks, 'runtime-default-table-dml', ['SELECT', 'INSERT', 'UPDATE', 'DELETE'].every(privilege =>
    defaultPrivileges.some(row => row.object_type === 'table' && row.privilege_type === privilege)
  ));
  addCheck(appChecks, 'runtime-default-sequence-usage-select', ['USAGE', 'SELECT'].every(privilege =>
    defaultPrivileges.some(row => row.object_type === 'sequence' && row.privilege_type === privilege)
  ));
  finishVerifier('legacy_app_role_optional_catalog_equivalence_v1', APP_ROLE_OPTIONAL_MIGRATIONS, appChecks);

  const canonicalChecks = [];
  addCheck(canonicalChecks, 'exact-080-forward-repair-ledger',
    exactMigrationRecorded(sourceMap, ledgerMap, '080_sync_events_technician_trail.sql', FORWARD_REPAIR_080_SHA256));
  const operationConstraint = checkedCatalog.constraints?.find(row => row.constraint_name === 'sync_events_operation_check');
  addCheck(canonicalChecks, 'sync-events-technician-trail-check',
    Boolean(operationConstraint && includesText(operationConstraint.definition, 'technician_trail')));
  finishVerifier('canonical_000_technician_trail_forward_080_v1', ['000_canonical_schema.sql'], canonicalChecks);

  const repairChecks = [];
  addCheck(repairChecks, 'exact-079-forward-repair-ledger',
    exactMigrationRecorded(sourceMap, ledgerMap, '079_forward_repair_security_definer_closure.sql', FORWARD_REPAIR_079_SHA256));
  const definer = checkedCatalog.roles?.find(row => row.rolname === 'opscore_auth_definer');
  addCheck(repairChecks, 'auth-definer-non-login-bypass-owner', Boolean(definer &&
    definer.rolbypassrls === true &&
    definer.rolsuper === false &&
    definer.rolcanlogin === false &&
    definer.rolcreatedb === false &&
    definer.rolcreaterole === false));

  const workerRolePresent = (checkedCatalog.roles || []).some((row) => row.rolname === 'opscore_worker');
  const verifiedRls = functionRow(checkedCatalog, 'opscore_security', 'verified_rls_context', '');
  addCheck(repairChecks, 'verified-rls-context-owner-and-search-path', Boolean(verifiedRls &&
    verifiedRls.security_definer === true &&
    verifiedRls.owner_role === 'opscore_auth_definer' &&
    (verifiedRls.function_config || []).includes('search_path=pg_catalog, opscore_security, pg_temp') &&
    verifiedRls.runtime_execute === true &&
    // Production Primary may omit the optional opscore_worker role; require worker
    // EXECUTE only when that role exists. Public EXECUTE must stay false.
    ((workerRolePresent && verifiedRls.worker_execute === true) || (!workerRolePresent && verifiedRls.worker_execute === false)) &&
    verifiedRls.public_execute === false));

  const spatialViewport = functionRow(checkedCatalog, 'opscore_security', 'spatial_features_in_viewport',
    'double precision, double precision, double precision, double precision, integer');
  addCheck(repairChecks, 'spatial-viewport-owner-search-path-and-execution', Boolean(spatialViewport &&
    spatialViewport.security_definer === true &&
    spatialViewport.owner_role === 'opscore_auth_definer' &&
    (spatialViewport.function_config || []).includes('search_path=pg_catalog, public, opscore_security, pg_temp') &&
    (spatialViewport.function_config || []).includes('row_security=off') &&
    spatialViewport.runtime_execute === true &&
    spatialViewport.public_execute === false));

  for (const functionName of ['opscore_current_tenant', 'opscore_current_user', 'opscore_access_mode']) {
    const accessor = functionRow(checkedCatalog, 'public', functionName);
    addCheck(repairChecks, 'signed-context-accessor-' + functionName, Boolean(accessor &&
      accessor.security_definer === false &&
      (accessor.function_config || []).includes('search_path=pg_catalog, public, opscore_security, pg_temp') &&
      includesText(accessor.function_definition, 'opscore_security.verified_rls_context') &&
      accessor.runtime_execute === true &&
      accessor.public_execute === false));
  }

  const privileged = functionRow(checkedCatalog, 'public', 'opscore_is_privileged');
  addCheck(repairChecks, 'privileged-helper-pinned-and-not-public', Boolean(privileged &&
    privileged.security_definer === true &&
    (privileged.function_config || []).includes('search_path=pg_catalog, public, pg_temp') &&
    privileged.runtime_execute === true &&
    privileged.public_execute === false));

  const spatialFeatures = tableRow(checkedCatalog, 'spatial_features');
  const spatialPrivileges = privilegeRow(checkedCatalog, 'spatial_features');
  addCheck(repairChecks, 'spatial-features-rls-and-definer-only-select', Boolean(
    spatialFeatures && spatialFeatures.rls_enabled === true && spatialFeatures.force_rls === true &&
    spatialPrivileges && spatialPrivileges.runtime_select === false && spatialPrivileges.auth_definer_select === true
  ));
  finishVerifier('forward_repair_079_v1', FORWARD_REPAIR_079_MIGRATIONS, repairChecks);

  const relevantMismatches = [];
  for (const [filename, record] of Object.entries(LEGACY_CHECKSUM_RECONCILIATIONS)) {
    const source = sourceMap.get(filename);
    const ledger = ledgerMap.get(filename);
    if (!source || !ledger ||
        String(source.sha256).toLowerCase() === String(ledger.sha256).toLowerCase() ||
        String(source.sha256).toLowerCase() !== record.sourceSha256 ||
        String(ledger.sha256).toLowerCase() !== record.ledgerSha256) continue;
    relevantMismatches.push(filename);
  }

  return {
    status: relevantMismatches.every(filename => verifiedLegacyMigrations.includes(filename)) ? 'PASS' : 'NOT_VERIFIED',
    verifiedLegacyMigrations: [...new Set(verifiedLegacyMigrations)].sort((a, b) => String(a).localeCompare(String(b))),
    relevantMismatches,
    unverifiedMismatches: relevantMismatches.filter(filename => !verifiedLegacyMigrations.includes(filename)),
    verifiers
  };
}

function failedLegacyMigrationCatalogVerification(reason) {
  return {
    status: 'NOT_VERIFIED',
    verifiedLegacyMigrations: [],
    relevantMismatches: [],
    unverifiedMismatches: [],
    verifiers: {
      catalogRead: {
        status: 'NOT_VERIFIED',
        checks: [{ name: 'catalog-query', status: 'NOT_VERIFIED', reason: String(reason || 'CATALOG_QUERY_FAILED') }]
      }
    }
  };
}

module.exports = {
  APP_ROLE_OPTIONAL_MIGRATIONS,
  FORWARD_REPAIR_079_MIGRATIONS,
  readProductionMigrationCatalog,
  verifyLegacyMigrationCatalog,
  failedLegacyMigrationCatalogVerification
};
