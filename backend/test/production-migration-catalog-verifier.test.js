'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {
  reconcileMigrationLedger
} = require('../src/production-migration-parity');
const {
  APP_ROLE_OPTIONAL_MIGRATIONS,
  FORWARD_REPAIR_079_MIGRATIONS,
  verifyLegacyMigrationCatalog
} = require('../src/production-migration-catalog-verifier');
const {
  FORWARD_REPAIR_079_SHA256,
  FORWARD_REPAIR_080_SHA256,
  LEGACY_CHECKSUM_RECONCILIATIONS
} = require('../src/postgres-migration-plan');

const digest = (char) => char.repeat(64);

function sourceAndLedger() {
  const names = [
    ...APP_ROLE_OPTIONAL_MIGRATIONS,
    ...FORWARD_REPAIR_079_MIGRATIONS,
    '000_canonical_schema.sql',
    '059_runtime_system_table_policy_and_privilege_alignment.sql',
    '062_autopilot_table_privilege_minimization.sql',
    '064_signed_tenant_context_work_orders_routing.sql',
    '065_signed_tenant_context_evidence_upload_chunks.sql',
    '067_signed_tenant_context_rls_policy_accessor_alignment.sql',
    '068_opscore_app_role_privilege_lockdown.sql',
    '079_forward_repair_security_definer_closure.sql',
    '080_sync_events_technician_trail.sql'
  ];
  const source = [];
  const ledger = [];
  for (const filename of names) {
    const record = LEGACY_CHECKSUM_RECONCILIATIONS[filename];
    const sha = record?.sourceSha256 ||
      (filename === '079_forward_repair_security_definer_closure.sql' ? FORWARD_REPAIR_079_SHA256 :
        filename === '080_sync_events_technician_trail.sql' ? FORWARD_REPAIR_080_SHA256 : digest('a'));
    source.push({ filename, sha256: sha });
    ledger.push({
      filename,
      sha256: record?.ledgerSha256 || sha
    });
  }
  return { source, ledger };
}

function policy(table_name, policy_name, overrides = {}) {
  return {
    table_name,
    policy_name,
    permissive: 'PERMISSIVE',
    roles: ['opscore_runtime'],
    cmd: 'ALL',
    qual: 'true',
    with_check: 'true',
    ...overrides
  };
}

function privilege(table_name, enabled) {
  return {
    table_name,
    runtime_select: enabled.includes('select'),
    runtime_insert: enabled.includes('insert'),
    runtime_update: enabled.includes('update'),
    runtime_delete: enabled.includes('delete'),
    runtime_truncate: enabled.includes('truncate'),
    auth_definer_select: false
  };
}

function catalogFixture() {
  const tableNames = [
    'sync_blocks','operational_event_receipts','evidence_uploads','evidence_upload_chunks','work_orders','appointments','decision_replays',
    'schema_migrations','feature_flags','safe_mode_states','control_plane_runs',
    'firewall_rate_buckets','login_throttle','worker_guard_system_events',
    'incident_replays','decision_memory','autopilot_proposals','spatial_features','spatial_ref_sys'
  ];
  const policies = [];
  for (const name of ['firewall_rate_buckets','login_throttle','worker_guard_system_events']) {
    policies.push(policy(name, 'opscore_system_table_guard'));
  }
  for (const name of ['sync_blocks','operational_event_receipts']) {
    policies.push(policy(name, 'opscore_tenant_isolation', {
      roles: ['public'],
      qual: 'organization_id = public.opscore_current_tenant()',
      with_check: 'organization_id = public.opscore_current_tenant()'
    }));
  }
  policies.push(policy('evidence_uploads','opscore_tenant_boundary_guard',{
    permissive:'RESTRICTIVE',
    roles:['public'],
    qual:'organization_id::text = public.opscore_current_tenant()',
    with_check:'organization_id::text = public.opscore_current_tenant()'
  }));
  policies.push(policy('evidence_upload_chunks','opscore_evidence_upload_chunks_signed_tenant',{
    permissive:'PERMISSIVE',
    roles:['public'],
    qual:'EXISTS (SELECT 1 FROM evidence_uploads WHERE organization_id = public.opscore_current_tenant())',
    with_check:'EXISTS (SELECT 1 FROM evidence_uploads WHERE organization_id = public.opscore_current_tenant())'
  }));
  policies.push(policy('evidence_upload_chunks','opscore_evidence_upload_chunks_signed_guard',{
    permissive:'RESTRICTIVE',
    roles:['public'],
    qual:'EXISTS (SELECT 1 FROM evidence_uploads WHERE organization_id = public.opscore_current_tenant())',
    with_check:'EXISTS (SELECT 1 FROM evidence_uploads WHERE organization_id = public.opscore_current_tenant())'
  }));
  policies.push(policy('work_orders','opscore_work_order_context',{
    permissive:'RESTRICTIVE',
    roles:['public'],
    qual:'organization_id = public.opscore_current_tenant() AND (public.opscore_is_privileged() OR assigned_to = public.opscore_current_user() OR created_by = public.opscore_current_user())',
    with_check:'organization_id = public.opscore_current_tenant()'
  }));
  policies.push(policy('appointments','opscore_appointment_context',{
    permissive:'RESTRICTIVE',
    roles:['public'],
    qual:'organization_id = public.opscore_current_tenant() AND (public.opscore_is_privileged() OR technician_id = public.opscore_current_user())',
    with_check:'organization_id = public.opscore_current_tenant()'
  }));
  policies.push(policy('schema_migrations','opscore_schema_migrations_owner_only',{
    roles:['neondb_owner']
  }));
  for (const name of ['incident_replays','decision_memory','autopilot_proposals']) {
    policies.push(policy(name,'opscore_tenant_permissive',{
      roles:['public'],
      qual:"organization_id = opscore_current_tenant() OR (organization_id IS NULL AND opscore_access_mode() = ANY (ARRAY['system'::text, 'backoffice'::text]))",
      with_check:"organization_id = opscore_current_tenant() OR (organization_id IS NULL AND opscore_access_mode() = ANY (ARRAY['system'::text, 'backoffice'::text]))"
    }));
    policies.push(policy(name,'opscore_tenant_boundary_guard',{
      permissive:'RESTRICTIVE',
      roles:['public'],
      qual:"organization_id = opscore_current_tenant() OR (organization_id IS NULL AND opscore_access_mode() = ANY (ARRAY['system'::text, 'backoffice'::text]))",
      with_check:"organization_id = opscore_current_tenant() OR (organization_id IS NULL AND opscore_access_mode() = ANY (ARRAY['system'::text, 'backoffice'::text]))"
    }));
  }

  const roles = [
    {rolname:'opscore_runtime',rolcanlogin:true,rolsuper:false,rolbypassrls:false,rolcreatedb:false,rolcreaterole:false},
    {rolname:'opscore_worker',rolcanlogin:false,rolsuper:false,rolbypassrls:false,rolcreatedb:false,rolcreaterole:false},
    {rolname:'opscore_auth_definer',rolcanlogin:false,rolsuper:false,rolbypassrls:true,rolcreatedb:false,rolcreaterole:false},
    {rolname:'neondb_owner',rolcanlogin:true,rolsuper:false,rolbypassrls:false,rolcreatedb:false,rolcreaterole:false}
  ];

  const tableRows = tableNames.map(table_name => ({
    table_name,
    rls_enabled: !['spatial_ref_sys'].includes(table_name),
    force_rls: !['spatial_ref_sys'].includes(table_name),
    relation_kind:'r'
  }));

  const columnManifest = {
    sync_blocks: {
      id:['text',true], organization_id:['text',true], actor_user_id:['text',true],
      block_id:['text',true], block_hash:['text',true], event_count:['bigint',true],
      first_client_event_id:['text',false], last_client_event_id:['text',false],
      received_at:['timestamp with time zone',true]
    },
    operational_event_receipts: {
      id:['text',true], organization_id:['text',true], event_key:['text',true],
      event_type:['text',true], aggregate_type:['text',true], aggregate_id:['text',true],
      payload_json:['text',true], event_sha256:['text',true],
      observed_at:['timestamp with time zone',true]
    },
    decision_replays: { id:['text',true], organization_id:['text',true] },
    incident_replays: {
      id:['text',true], organization_id:['text',true], incident_ref:['text',true],
      from_at:['text',true], to_at:['text',true], timeline_json:['text',true],
      timeline_sha256:['text',true], created_by:['text',true], created_at:['text',true]
    },
    decision_memory: {
      id:['text',true], organization_id:['text',true], decision_id:['text',true],
      learning_key:['text',true], summary:['text',true], success:['integer',true],
      confidence:['real',true], created_by:['text',true], created_at:['text',true]
    },
    autopilot_proposals: {
      id:['text',true], organization_id:['text',true], incident_ref:['text',false],
      action_type:['text',true], target_json:['text',true], reasons_json:['text',true],
      risk:['text',true], approval_required:['integer',true], status:['text',true],
      proposal_json:['text',true], proposal_sha256:['text',true],
      created_by:['text',true], approved_by:['text',false], approved_at:['text',false],
      executed_by:['text',false], executed_at:['text',false], created_at:['text',true]
    }
  };
  const columns = Object.entries(columnManifest).flatMap(([table_name, values]) =>
    Object.entries(values).map(([column_name, [column_type, not_null]]) =>
      ({table_name,column_name,column_type,not_null})
    )
  );

  const indexes = [
    {table_name:'sync_blocks',index_name:'idx_sync_blocks_org_actor_received',is_unique:false,is_valid:true,definition:'CREATE INDEX idx_sync_blocks_org_actor_received ON public.sync_blocks (organization_id, actor_user_id, received_at)'},
    {table_name:'operational_event_receipts',index_name:'idx_operational_event_receipts_org_observed',is_unique:false,is_valid:true,definition:'CREATE INDEX idx_operational_event_receipts_org_observed ON public.operational_event_receipts (organization_id, observed_at)'},
    {table_name:'decision_replays',index_name:'idx_decision_replays_id_org_uq',is_unique:true,is_valid:true,definition:'CREATE UNIQUE INDEX idx_decision_replays_id_org_uq ON public.decision_replays (id, organization_id)'},
    {table_name:'incident_replays',index_name:'idx_incident_replays_org_created',is_unique:false,is_valid:true,definition:'CREATE INDEX idx_incident_replays_org_created ON public.incident_replays (organization_id, created_at)'},
    {table_name:'decision_memory',index_name:'idx_decision_memory_org_key',is_unique:false,is_valid:true,definition:'CREATE INDEX idx_decision_memory_org_key ON public.decision_memory (organization_id, learning_key, created_at)'},
    {table_name:'autopilot_proposals',index_name:'idx_autopilot_org_status',is_unique:false,is_valid:true,definition:'CREATE INDEX idx_autopilot_org_status ON public.autopilot_proposals (organization_id, status, created_at)'}
  ];

  const privileges = [
    privilege('schema_migrations',[]),
    privilege('feature_flags',['select','insert','update']),
    privilege('safe_mode_states',['select','insert','update']),
    privilege('control_plane_runs',['insert']),
    privilege('login_throttle',['select','insert','update','delete']),
    privilege('firewall_rate_buckets',['select','insert','update','delete']),
    privilege('worker_guard_system_events',['insert']),
    privilege('incident_replays',['select','insert']),
    privilege('decision_memory',['select','insert']),
    privilege('autopilot_proposals',['select','insert','update']),
    privilege('spatial_ref_sys',['select']),
    privilege('spatial_features',[])
  ];
  privileges.find(x=>x.table_name==='spatial_features').auth_definer_select=true;

  const functions = [
    {schema_name:'opscore_security',function_name:'verified_rls_context',identity_args:'',security_definer:true,owner_role:'opscore_auth_definer',function_config:['search_path=pg_catalog, opscore_security, pg_temp'],runtime_execute:true,worker_execute:true,public_execute:false},
    {schema_name:'opscore_security',function_name:'spatial_features_in_viewport',identity_args:'double precision, double precision, double precision, double precision, integer',security_definer:true,owner_role:'opscore_auth_definer',function_config:['search_path=pg_catalog, public, opscore_security, pg_temp','row_security=off'],runtime_execute:true,public_execute:false},
    ...['opscore_current_tenant','opscore_current_user','opscore_access_mode'].map(function_name=>({schema_name:'public',function_name,identity_args:'',security_definer:false,owner_role:'neondb_owner',function_config:['search_path=pg_catalog, public, opscore_security, pg_temp'],function_definition:'SELECT opscore_security.verified_rls_context()',runtime_execute:true,public_execute:false})),
    {schema_name:'public',function_name:'opscore_is_privileged',identity_args:'',security_definer:true,owner_role:'neondb_owner',function_config:['search_path=pg_catalog, public, pg_temp'],runtime_execute:true,public_execute:false}
  ];

  return {
    roles,tables:tableRows,policies,functions,privileges,
    defaultPrivileges:[
      ...['SELECT','INSERT','UPDATE','DELETE'].map(privilege_type=>({object_type:'table',privilege_type})),
      ...['USAGE','SELECT'].map(privilege_type=>({object_type:'sequence',privilege_type}))
    ],
    databasePrivileges:{runtime_can_create_database:false,runtime_can_create_schema:false},
    columns,
    indexes,
    constraints:[
      {table_name:'sync_events',constraint_name:'sync_events_operation_check',definition:"CHECK (operation = ANY (ARRAY['status_update','technician_trail','signoff']))"},
      {table_name:'sync_blocks',constraint_name:'sync_blocks_organization_id_actor_user_id_block_id_key',definition:'UNIQUE (organization_id, actor_user_id, block_id)'},
      {table_name:'operational_event_receipts',constraint_name:'operational_event_receipts_organization_id_event_key_key',definition:'UNIQUE (organization_id, event_key)'},
      {table_name:'incident_replays',constraint_name:'incident_replays_timeline_sha256_check',definition:"CHECK (timeline_sha256 ~ '^[0-9a-f]{64}$')"},
      {table_name:'decision_memory',constraint_name:'decision_memory_success_check',definition:'CHECK (success IN (0, 1))'},
      {table_name:'decision_memory',constraint_name:'decision_memory_confidence_check',definition:'CHECK (confidence >= 0 AND confidence <= 1)'},
      {table_name:'decision_memory',constraint_name:'decision_memory_tenant_decision_fkey',definition:'FOREIGN KEY (decision_id, organization_id) REFERENCES public.decision_replays(id, organization_id)'},
      {table_name:'decision_memory',constraint_name:'decision_memory_tenant_decision_learning_uq',definition:'UNIQUE (organization_id, decision_id, learning_key)'},
      {table_name:'autopilot_proposals',constraint_name:'autopilot_proposals_risk_check',definition:"CHECK (risk IN ('low', 'medium', 'high', 'critical'))"},
      {table_name:'autopilot_proposals',constraint_name:'autopilot_proposals_approval_required_check',definition:'CHECK (approval_required IN (0, 1))'},
      {table_name:'autopilot_proposals',constraint_name:'autopilot_proposals_status_check',definition:"CHECK (status IN ('pending', 'approved', 'rejected', 'executed', 'expired'))"},
      {table_name:'autopilot_proposals',constraint_name:'autopilot_proposals_proposal_sha256_check',definition:"CHECK (proposal_sha256 ~ '^[0-9a-f]{64}$')"}
    ]
  };
}

test('production migration parity requires exact source and ledger checksums', () => {
  const source = [{ filename: '001_initial.sql', sha256: digest('a') }];
  const exact = reconcileMigrationLedger(source, [{ filename: '001_initial.sql', sha256: digest('a') }]);
  assert.equal(exact.status, 'LEDGER_COMPLETE');
  assert.equal(exact.matchedCount, 1);
  assert.equal(exact.blockerCount, 0);

  const changed = reconcileMigrationLedger(source, [{ filename: '001_initial.sql', sha256: digest('b') }]);
  assert.equal(changed.status, 'LEDGER_BLOCKED');
  assert.equal(changed.blockerCount, 1);
  assert.equal(changed.blockers[0].code, 'MIGRATION_CHECKSUM_MISMATCH');
});

test('production migration parity rejects missing, duplicate, and orphaned ledger rows', () => {
  const source = [{ filename: '001_initial.sql', sha256: digest('a') }];
  const missing = reconcileMigrationLedger(source, []);
  assert.equal(missing.status, 'LEDGER_PENDING');
  assert.equal(missing.pendingCount, 1);

  const duplicate = reconcileMigrationLedger(source, [
    { filename: '001_initial.sql', sha256: digest('a') },
    { filename: '001_initial.sql', sha256: digest('a') }
  ]);
  assert.equal(duplicate.status, 'LEDGER_BLOCKED');
  assert.ok(duplicate.blockers.some((item) => item.code === 'MIGRATION_LEDGER_DUPLICATE_FILENAME'));

  const orphan = reconcileMigrationLedger(source, [
    { filename: '001_initial.sql', sha256: digest('a') },
    { filename: '999_removed.sql', sha256: digest('c') }
  ]);
  assert.equal(orphan.status, 'LEDGER_BLOCKED');
  assert.ok(orphan.blockers.some((item) => item.code === 'MIGRATION_LEDGER_ORPHANED_ROW'));
});

test('production migration parity rejects malformed ledger rows', () => {
  const source = [{ filename: '001_initial.sql', sha256: digest('a') }];
  const malformed = reconcileMigrationLedger(source, [
    { filename: '001_initial.sql', sha256: 'not-a-sha256' }
  ]);
  assert.equal(malformed.status, 'LEDGER_BLOCKED');
  assert.ok(malformed.blockers.some((item) => item.code === 'MIGRATION_LEDGER_ROW_INVALID'));
});

test('live production parity runner is read-only, TLS-verified and checksum-bound', () => {
  const runner = fs.readFileSync(
    path.resolve(__dirname, '../scripts/verify-production-migration-parity.js'),
    'utf8'
  );
  assert.match(runner, /ssl:\s*\{\s*rejectUnauthorized:\s*true\s*\}/);
  assert.match(runner, /BEGIN READ ONLY/);
  assert.match(runner, /ROLLBACK/);
  assert.match(runner, /SELECT filename, sha256 FROM public\\.schema_migrations/);
  assert.doesNotMatch(runner, /rejectUnauthorized:\\s*false/);
});

test('production migration parity keeps suffix migrations distinct and numerically ordered', () => {
  const source = [
    { filename: '032_next.sql', sha256: digest('c') },
    { filename: '031b_sessions.sql', sha256: digest('b') },
    { filename: '031_initial.sql', sha256: digest('a') }
  ];
  const ledger = [
    { filename: '031_initial.sql', sha256: digest('a') },
    { filename: '031b_sessions.sql', sha256: digest('b') },
    { filename: '032_next.sql', sha256: digest('c') }
  ];
  const result = reconcileMigrationLedger(source, ledger);
  assert.equal(result.status, 'LEDGER_COMPLETE');
  assert.equal(result.matchedCount, 3);
});

test('legacy app-role checksum drift only skips after strict live catalog equivalence', () => {
  const { source, ledger } = sourceAndLedger();
  const verified = verifyLegacyMigrationCatalog(source, ledger, catalogFixture());
  assert.equal(verified.verifiers.legacy_app_role_optional_catalog_equivalence_v1.status, 'PASS');
  assert.equal(verified.verifiedLegacyMigrations.length, 14);
  const reconciled = reconcileMigrationLedger(source, ledger, verified.verifiedLegacyMigrations);
  assert.equal(reconciled.status, 'LEDGER_COMPLETE');
  assert.equal(reconciled.blockerCount, 0);
});

test('legacy app-role drift remains blocked when opscore_app is still login-capable or runtime catalog is unsafe', () => {
  const { source, ledger } = sourceAndLedger();
  const withApp = catalogFixture();
  withApp.roles.push({rolname:'opscore_app',rolcanlogin:true,rolsuper:false,rolbypassrls:false,rolcreatedb:false,rolcreaterole:false,rolinherit:true,outgoing_membership_count:1,unexpected_memberships:[]});
  const result = verifyLegacyMigrationCatalog(source, ledger, withApp);
  assert.equal(result.verifiers.legacy_app_role_optional_catalog_equivalence_v1.status, 'NOT_VERIFIED');
  assert.ok(result.unverifiedMismatches.includes('023_contextual_sync_and_rls.sql'));

  const noForce = catalogFixture();
  noForce.tables.find(row=>row.table_name==='incident_replays').force_rls=false;
  const failed = verifyLegacyMigrationCatalog(source, ledger, noForce);
  assert.equal(failed.verifiers.legacy_app_role_optional_catalog_equivalence_v1.status, 'NOT_VERIFIED');
  assert.ok(failed.unverifiedMismatches.includes('061_operational_autopilot_tenant_persistence.sql'));
});

test('legacy app-role checksum drift accepts the exact 068 inert-role postcondition', () => {
  const { source, ledger } = sourceAndLedger();
  const catalog = catalogFixture();
  catalog.roles.push({
    rolname:'opscore_app',
    rolcanlogin:false,
    rolsuper:false,
    rolbypassrls:false,
    rolcreatedb:false,
    rolcreaterole:false,
    rolinherit:false,
    outgoing_membership_count:1,
    unexpected_memberships:[]
  });
  const result = verifyLegacyMigrationCatalog(source, ledger, catalog);
  assert.equal(result.verifiers.legacy_app_role_optional_catalog_equivalence_v1.status, 'PASS');
  assert.ok(result.verifiedLegacyMigrations.includes('023_contextual_sync_and_rls.sql'));
});

test('legacy app-role checksum drift rejects unexpected outgoing role membership', () => {
  const { source, ledger } = sourceAndLedger();
  const catalog = catalogFixture();
  catalog.roles.push({
    rolname:'opscore_app',
    rolcanlogin:false,
    rolsuper:false,
    rolbypassrls:false,
    rolcreatedb:false,
    rolcreaterole:false,
    rolinherit:false,
    outgoing_membership_count:2,
    unexpected_memberships:['opscore_runtime']
  });
  const result = verifyLegacyMigrationCatalog(source, ledger, catalog);
  assert.equal(result.verifiers.legacy_app_role_optional_catalog_equivalence_v1.status, 'NOT_VERIFIED');
  assert.ok(result.unverifiedMismatches.includes('023_contextual_sync_and_rls.sql'));
});

test('canonical 000 and 071/075 checksum drift require exact forward repair plus catalog proof', () => {
  const { source, ledger } = sourceAndLedger();
  const catalog = catalogFixture();
  const result = verifyLegacyMigrationCatalog(source, ledger, catalog);
  assert.ok(result.verifiedLegacyMigrations.includes('000_canonical_schema.sql'));
  assert.ok(result.verifiedLegacyMigrations.includes('071_signed_rls_context_all_access_modes.sql'));
  assert.ok(result.verifiedLegacyMigrations.includes('075_signed_rls_spatial_viewport_query.sql'));

  const badSpatial = catalogFixture();
  badSpatial.functions.find(row=>row.function_name==='spatial_features_in_viewport').public_execute=true;
  const failed = verifyLegacyMigrationCatalog(source, ledger, badSpatial);
  assert.ok(!failed.verifiedLegacyMigrations.includes('071_signed_rls_context_all_access_modes.sql'));
  assert.ok(!failed.verifiedLegacyMigrations.includes('075_signed_rls_spatial_viewport_query.sql'));

  const badConstraint = catalogFixture();
  badConstraint.constraints[0].definition = "CHECK (operation IN ('status_update'))";
  const failedCanonical = verifyLegacyMigrationCatalog(source, ledger, badConstraint);
  assert.ok(!failedCanonical.verifiedLegacyMigrations.includes('000_canonical_schema.sql'));
});

test('evidence chunk catalog rejects a missing parent RLS or signed restrictive guard policy', () => {
  const { source, ledger } = sourceAndLedger();
  const catalog = catalogFixture();
  catalog.policies = catalog.policies.filter(row =>
    !(row.table_name === 'evidence_upload_chunks' && row.policy_name === 'opscore_evidence_upload_chunks_signed_guard')
  );
  const result = verifyLegacyMigrationCatalog(source, ledger, catalog);
  assert.equal(result.verifiers.legacy_app_role_optional_catalog_equivalence_v1.status, 'NOT_VERIFIED');
  assert.ok(result.unverifiedMismatches.includes('061_operational_autopilot_tenant_persistence.sql'));
});

test('autopilot catalog rejects broad tenant predicates even when policy names exist', () => {
  const { source, ledger } = sourceAndLedger();
  const catalog = catalogFixture();
  const policy = catalog.policies.find(row =>
    row.table_name === 'autopilot_proposals' && row.policy_name === 'opscore_tenant_boundary_guard'
  );
  policy.qual = 'true';
  const result = verifyLegacyMigrationCatalog(source, ledger, catalog);
  assert.equal(result.verifiers.legacy_app_role_optional_catalog_equivalence_v1.status, 'NOT_VERIFIED');
  assert.ok(result.unverifiedMismatches.includes('061_operational_autopilot_tenant_persistence.sql'));
});

test('autopilot catalog rejects missing tenant table columns or indexes', () => {
  const { source, ledger } = sourceAndLedger();
  const catalog = catalogFixture();
  catalog.columns = catalog.columns.filter(row =>
    !(row.table_name === 'decision_memory' && row.column_name === 'decision_id')
  );
  const result = verifyLegacyMigrationCatalog(source, ledger, catalog);
  assert.equal(result.verifiers.legacy_app_role_optional_catalog_equivalence_v1.status, 'NOT_VERIFIED');
  assert.ok(result.unverifiedMismatches.includes('061_operational_autopilot_tenant_persistence.sql'));
});

test('signed tenant policy catalog rejects direct caller-controlled tenant GUCs', () => {
  const { source, ledger } = sourceAndLedger();
  const catalog = catalogFixture();
  catalog.policies.find(row => row.table_name === 'work_orders' && row.policy_name === 'opscore_work_order_context')
    .qual = "organization_id = current_setting('app.tenant_id', true)";
  const result = verifyLegacyMigrationCatalog(source, ledger, catalog);
  assert.equal(result.verifiers.legacy_app_role_optional_catalog_equivalence_v1.status, 'NOT_VERIFIED');
  assert.ok(result.unverifiedMismatches.includes('023_contextual_sync_and_rls.sql'));
});

test('signed accessor functions must be verifier-backed, pinned and not executable by PUBLIC', () => {
  const { source, ledger } = sourceAndLedger();
  const catalog = catalogFixture();
  catalog.functions.find(row => row.function_name === 'opscore_current_tenant').public_execute = true;
  const result = verifyLegacyMigrationCatalog(source, ledger, catalog);
  assert.equal(result.verifiers.forward_repair_079_v1.status, 'NOT_VERIFIED');
  assert.ok(result.unverifiedMismatches.includes('071_signed_rls_context_all_access_modes.sql'));
});

test('unknown historical checksum drift is never accepted by catalog verifier or migration plan', () => {
  const source = [{filename:'042_control_plane_tables.sql',sha256:'a'.repeat(64)}];
  const ledger = [{filename:'042_control_plane_tables.sql',sha256:'b'.repeat(64)}];
  const verified = verifyLegacyMigrationCatalog(source, ledger, catalogFixture());
  assert.ok(!verified.verifiedLegacyMigrations.includes('042_control_plane_tables.sql'));
  const plan = reconcileMigrationLedger(source, ledger, verified.verifiedLegacyMigrations);
  assert.equal(plan.status, 'LEDGER_BLOCKED');
  assert.equal(plan.blockers[0].code, 'MIGRATION_CHECKSUM_MISMATCH');
});

test('live production parity runner uses read-only transactions and a catalog-evidence savepoint', () => {
  const runner = fs.readFileSync(
    path.resolve(__dirname, '../scripts/verify-production-migration-parity.js'),
    'utf8'
  );
  assert.match(runner, /BEGIN READ ONLY/);
  assert.match(runner, /SAVEPOINT migration_catalog_verification/);
  assert.match(runner, /ROLLBACK TO SAVEPOINT migration_catalog_verification/);
  assert.match(runner, /readProductionMigrationCatalog/);
  assert.match(runner, /verifyLegacyMigrationCatalog/);
});
