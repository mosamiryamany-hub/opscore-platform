'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..', '..');
const workflowDir = path.join(root, '.github', 'workflows');
const previewApplyPath = path.join(workflowDir, 'apply-preview-migrations.yml');
const previewApply = fs.readFileSync(previewApplyPath, 'utf8');

test('Preview migrations require one exact isolated non-primary branch, API-resolved endpoint and application database', () => {
  const workflowCall = previewApply.match(/workflow_call:\n([\s\S]*?)\n  push:/)?.[1] || '';
  const workflowDispatch = previewApply.match(/workflow_dispatch:\n([\s\S]*?)\n\npermissions:/)?.[1] || '';
  const workflowCallBranch = workflowCall.match(/branch:\n([\s\S]*?)(?=\n\s{6}database:)/)?.[1] || '';
  const workflowDispatchBranch = workflowDispatch.match(/branch:\n([\s\S]*?)(?=\n\s{6}database:)/)?.[1] || '';
  assert.match(workflowCallBranch, /required: false/);
  assert.match(workflowCallBranch, /default: ""/);
  assert.match(workflowDispatchBranch, /required: false/);
  assert.match(workflowDispatchBranch, /default: ""/);
  assert.equal((previewApply.match(/default: "br-late-tooth-bct8gj8h"/g) || []).length, 0);
  assert.match(previewApply, /INPUT_BRANCH:.*\|\| ''/);
  assert.match(previewApply, /BRANCH_ID="\$INPUT_BRANCH"/);
  assert.match(previewApply, /branch\.get\("id"\) != os\.environ\["BRANCH_ID"\]/);
  assert.match(previewApply, /branch\.get\("project_id"\) != os\.environ\["PROJECT_ID"\]/);
  assert.match(previewApply, /branch\.get\("parent_id"\) != os\.environ\["PRIMARY_BRANCH_ID"\]/);
  assert.match(previewApply, /branch\.get\("current_state"\) != "ready"/);
  assert.match(previewApply, /primary\.get\("primary"\) is not True/);
  assert.match(previewApply, /primary\.get\("default"\) is not True/);
  assert.match(previewApply, /branch\.get\("protected"\) is True/);
  assert.match(previewApply, /REFUSING_NEON_PROTECTED_BRANCH/);
  assert.match(previewApply, /primary\.get\("project_id"\) != os\.environ\["PROJECT_ID"\]/);
  assert.ok(previewApply.indexOf('Bind exact isolated Neon acceptance branch') < previewApply.indexOf('Resolve isolated Neon owner and runtime connections'));
  assert.ok(previewApply.includes("pull_request:\n    branches:\n      - main\n    paths:"));
  assert.ok(previewApply.includes("github.head_ref == 'ops/acceptance-neon-target-2026-11-19'"));
  assert.match(previewApply, /database:[\s\S]*?required: true[\s\S]*?default: "opscore_http_acceptance_ci"/);
  assert.match(previewApply, /INPUT_DB.*opscore_http_acceptance_ci/);
  assert.match(previewApply, /Create and bind a fresh isolated Preview HTTP acceptance database/);
  assert.match(previewApply, /CREATE DATABASE \$ACCEPTANCE_DATABASE TEMPLATE template0 OWNER neondb_owner/);
  assert.match(previewApply, /PREVIEW_EMPTY_DB=PASS/);
  assert.ok(previewApply.includes("n.nspname !~ '^pg_'"));
  assert.match(previewApply, /PREVIEW_EMPTY_DB_CONTAINS_USER_RELATIONS/);
  assert.match(previewApply, /SELECT pg_get_userbyid\\(datdba\\) FROM pg_database WHERE datname = current_database\\(\\)/);
  assert.ok(previewApply.includes("- name: Clear unintended opscore_app memberships on isolated Preview\n        if: github.ref == 'refs/heads/main' || github.event_name == 'workflow_dispatch' || github.head_ref == 'fix/preview-empty-http-db-20261223'"));
  const acceptanceTargetValidator = fs.readFileSync(path.join(root, 'backend', 'scripts', 'validate-postgres-acceptance-target.js'), 'utf8');
  assert.match(acceptanceTargetValidator, /ACCEPTANCE_DATABASES = new Set\(\['opscore_http_acceptance_ci', 'opscore_http_acceptance', 'opscore_acceptance'\]\)/);
  assert.match(previewApply, /PREVIEW_EMPTY_DB_CONNECTION_SOURCE_MISMATCH/);
  assert.ok(previewApply.indexOf('Create and bind a fresh isolated Preview HTTP acceptance database') < previewApply.indexOf('Run PostgreSQL HTTP commercial acceptance against isolated Neon'));
  assert.ok(previewApply.includes("github.head_ref == 'fix/preview-empty-http-db-20261223'"));
  assert.match(previewApply, /current_database\(\) <> 'opscore_http_acceptance_ci'/);
  assert.match(previewApply, /OPSC_MIGRATION_TARGET_CLASS: preview/);
  assert.match(previewApply, /OPSC_MIGRATION_EXPECTED_OWNER_ROLE: neondb_owner/);
  assert.ok(previewApply.includes("('OPSC_MIGRATION_DATABASE_URL','neondb_owner','owner.uri')"));
  assert.match(previewApply, /OPSC_PREVIEW_BOOTSTRAP_DATABASE_URL/);
  assert.match(previewApply, /checks=[\s\S]*?OPSC_PREVIEW_BOOTSTRAP_DATABASE_URL','opscore_owner','bootstrap\.uri'/);
  assert.match(previewApply, /PREVIEW_BOOTSTRAP_LOGIN_ROLE_MUST_BE_OPSCORE_OWNER/);
  assert.match(previewApply, /PREVIEW_MIGRATION_OWNER_PRIVILEGES_INVALID/);
  assert.match(previewApply, /has_database_privilege\('neondb_owner',current_database\(\),'CREATE'\)/);
  assert.match(previewApply, /has_database_privilege\('neondb_owner',current_database\(\),'CREATE'\)/);
  assert.doesNotMatch(previewApply, /CREATE ROLE opscore_app/);
  assert.doesNotMatch(previewApply, /OPSC_MIGRATION_PREVIEW_ALLOW_UNREVOCABLE_APP_MEMBERS/);
  assert.match(previewApply, /has_schema_privilege\('neondb_owner','public','CREATE'\)/);
  assert.doesNotMatch(previewApply, /GRANT CREATE ON DATABASE opscore_acceptance TO neondb_owner/);
  assert.doesNotMatch(previewApply, /GRANT CREATE, USAGE ON SCHEMA public TO neondb_owner/);
  assert.doesNotMatch(previewApply, /GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO neondb_owner/);
  assert.doesNotMatch(previewApply, /GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO neondb_owner/);
  assert.doesNotMatch(previewApply, /has_sequence_privilege\('neondb_owner'/);
  const previewApplyLines = previewApply.split(/\r?\n/);
  assert.equal(previewApplyLines.some(line => line.trim() === 'DO $'), false);
  assert.equal(previewApplyLines.some(line => line.trim() === 'END $;'), false);
  assert.equal(previewApplyLines.some(line => line.trim() === 'THEN' && line.length - line.trimStart().length < 10), false);
  assert.equal(previewApplyLines.filter(line => line.trim() === 'DO $$').length, previewApplyLines.filter(line => line.trim() === 'END $$;').length);

  assert.match(previewApply, /NEON_MIGRATION_BOOTSTRAP_AND_RUNTIME_CONNECTIONS=PASS roles=neondb_owner,opscore_owner,opscore_runtime TLS=verify-full/);
  assert.match(previewApply, /chmod 600 [^\n]*owner\.uri[^\n]*runtime\.uri[^\n]*bootstrap\.uri/);
  assert.match(previewApply, /PREVIEW_MIGRATION_LOGIN_ROLE_MUST_BE_NEONDB_OWNER/);
  assert.match(previewApply, /PREVIEW_BOOTSTRAP_ROLE_CAPABILITIES_INVALID/);
  assert.match(previewApply, /PREVIEW_MIGRATION_HASHES_057_065_070=PASS/);
  assert.match(previewApply, /st != \"APPLIED_AND_VERIFIED\"/);
  assert.match(previewApply, /APPLY_STATUS_NOT_VERIFIED/);
  assert.doesNotMatch(previewApply, /PREVIEW_MIGRATION_APPLY=NOT_APPLICABLE_ROLE_MODEL/);
  assert.doesNotMatch(previewApply, /PREVIEW_ACCEPTANCE=PASS_WITH_ROLE_MODEL_LIMITATION/);
  // The canonical migration-owner contract requires these capabilities, but
  // must never grant SUPERUSER; runtime-role restrictions are checked separately.
  assert.match(previewApply, /CREATE ROLE neondb_owner WITH LOGIN NOSUPERUSER BYPASSRLS CREATEDB CREATEROLE/);
  assert.doesNotMatch(previewApply, /ALTER ROLE neondb_owner/);
  assert.doesNotMatch(previewApply, /ALTER ROLE neondb_owner WITH LOGIN NOSUPERUSER/);
  assert.match(previewApply, /migration_role\.rolsuper IS NOT FALSE/);
  assert.match(previewApply, /migration_role\.rolbypassrls IS NOT TRUE/);
  assert.match(previewApply, /migration_role\.rolcreatedb IS NOT TRUE/);
  assert.match(previewApply, /migration_role\.rolcreaterole IS NOT TRUE/);
  assert.doesNotMatch(previewApply, /OPSC_MIGRATION_PINNED_NEON_IDENTITY/);
  assert.doesNotMatch(previewApply, /DRY_RUN_NEON_PINNED_IDENTITY_MISMATCH|APPLY_NEON_PINNED_IDENTITY_MISMATCH/);
  assert.match(previewApply, /NEON_ACCEPTANCE_READ_WRITE_ENDPOINT_NOT_UNIQUE/);
  assert.match(previewApply, /get\("endpoints"\)/, 'ephemeral endpoint must come from Neon Create Branch response');
  assert.match(previewApply, /NEON_EPHEMERAL_CREATE_ENDPOINT_NOT_UNIQUE/);
  assert.ok(previewApply.includes('branches/$BRANCH_ID/endpoints'), 'existing branch lookup must be branch-scoped');
  assert.doesNotMatch(previewApply, /\/projects\/\$\{PROJECT_ID\}\/endpoints\?limit=100/);
  assert.match(previewApply, /branch_id.*BRANCH_ID/);
  assert.ok(previewApply.includes("EXPECTED_HOST: ${{ steps.neon.outputs.host }}"), "preview connection host must be API-resolved for the exact isolated branch");
  assert.ok(previewApply.includes("SOURCE_HOST: ep-cold-pine-bc345jqk.c-16.us-east-1.aws.neon.tech"), "Vercel source connection rebinding must accept only the exact source host");
  assert.match(previewApply, /urlunsplit/);
  assert.ok(previewApply.includes('identity.get("verified") is not True'), "Neon identity must be verified from the live API response");
  assert.match(previewApply, /DRY_RUN_NEON_API_IDENTITY_NOT_VERIFIED/);
  assert.match(previewApply, /APPLY_NEON_API_IDENTITY_NOT_VERIFIED/);
  assert.ok(previewApply.includes("OPSC_MIGRATION_EXPECTED_BRANCH_ID: ${{ steps.neon.outputs.branch_id }}"));
  assert.ok(previewApply.includes("OPSC_MIGRATION_CONFIRM_BRANCH_ID: ${{ steps.neon.outputs.branch_id }}"));
  assert.match(previewApply, /identity\.get\("branchId"\) != os\.environ\["OPSC_MIGRATION_EXPECTED_BRANCH_ID"\]/);
  assert.equal((previewApply.match(/br-late-tooth-bct8gj8h/g) || []).length, 0);
  assert.match(previewApply, /PRIMARY_BRANCH_ID=\x27br-proud-salad-bcshhdap\x27/);
  assert.match(previewApply, /OPSC_MIGRATION_DATABASE_URL/);
  assert.match(previewApply, /OPSC_ACCEPTANCE_RUNTIME_DATABASE_URL/);
  assert.match(previewApply, /VERCEL_NEON_CONNECTION_IDENTITY_MISMATCH/);
  assert.match(previewApply, /api\.vercel\.com\/v1\/projects/);
  assert.doesNotMatch(previewApply, /api\.vercel\.com\/v10\/projects/);
  assert.match(previewApply, /XioB0RDQKWQQVbky/);
  assert.match(previewApply, /NEON_API_KEY: \$\{\{ secrets\.NEON_API_KEY \}\}/);
  assert.match(previewApply, /Authorization: Bearer \$NEON_API_KEY/);
  assert.doesNotMatch(previewApply, /echo[^\n]*\$NEON_API_KEY|add-mask[^\n]*NEON_API_KEY|reveal_password/);
  assert.match(previewApply, /sslmode.*verify-full/);
  assert.match(previewApply, /PROJECT_ID='summer-leaf-18448271'/);
  assert.doesNotMatch(previewApply, /sweet-union-58466913/);
  assert.match(previewApply, /node-version: "22\.23\.4"/);
  assert.doesNotMatch(previewApply, /auto-detect|any\(k in lname|dry-run\.json" \|\| true/);
});

test('dedicated direct SQL Preview 068 workflow is removed in favor of the guarded migration runner', () => {
  assert.equal(fs.existsSync(path.join(workflowDir, 'apply-preview-migration-068.yml')), false);
});

test('every third-party GitHub Action used by repository workflows is pinned to a full commit SHA', () => {
  const files = fs.readdirSync(workflowDir).filter(name => /\.ya?ml$/.test(name));
  const floating = [];
  for (const file of files) {
    const source = fs.readFileSync(path.join(workflowDir, file), 'utf8');
    for (const match of source.matchAll(/^\s*uses:\s*([^\s#]+)/gm)) {
      const action = match[1];
      if (action.startsWith('./')) continue;
      if (!/^[^@]+@[a-f0-9]{40}$/.test(action)) floating.push(file + ':' + action);
    }
  }
  assert.deepEqual(floating, []);
});

test('historical migrations tolerate the absent legacy opscore_app role without weakening runtime RLS', () => {
  const sqlDir = path.join(root, 'backend', 'sql', 'postgres');
  const read = name => fs.readFileSync(path.join(sqlDir, name), 'utf8');
  const guarded = [
    '023_contextual_sync_and_rls.sql',
    '043_work_order_context_privileged_definer.sql',
    '046_migration_ledger_access_lockdown.sql',
    '047_control_plane_runtime_privileges.sql',
    '048_system_table_app_grants.sql',
    '049_app_role_table_privileges.sql',
    '050_app_role_schema_create.sql',
    '051_revoke_runtime_role_ddl_privileges.sql',
    '061_operational_autopilot_tenant_persistence.sql'
  ];
  for (const name of guarded) {
    const source = read(name);
    assert.match(source, /IF EXISTS\s*\(SELECT 1 FROM pg_catalog\.pg_roles WHERE rolname\s*=\s*'opscore_app'\)/, name);
  }
  const systemRls = read('044_system_tables_rls.sql');
  assert.match(systemRls, /policy_role\s*:=\s*'opscore_runtime'/);
  assert.match(systemRls, /CREATE POLICY opscore_system_table_guard/);
  assert.match(systemRls, /ENABLE ROW LEVEL SECURITY/);
  assert.match(systemRls, /FORCE ROW LEVEL SECURITY/);
  const legacy = read('068_opscore_app_role_privilege_lockdown.sql');
  assert.match(legacy, /OPSC_LEGACY_APP_ROLE_ABSENT_TREATED_AS_LOCKED/);
  assert.doesNotMatch(previewApply, /CREATE ROLE opscore_app/);
  const migrationRunner = fs.readFileSync(path.join(root, 'backend', 'scripts', 'apply-postgres-migrations.js'), 'utf8');
  assert.match(migrationRunner, /set_config\('opscore\.app_role',CASE WHEN EXISTS\(SELECT 1 FROM pg_catalog\.pg_roles WHERE rolname='opscore_app'\) THEN 'opscore_app' ELSE '' END,true\)/);
  assert.doesNotMatch(migrationRunner, /set_config\('opscore\.app_role','opscore_app'/);
});

test('Preview HTTP acceptance passes the bootstrap URL only to exact-target fixture cleanup', () => {
  assert.match(previewApply, /OPSC_PG_ACCEPTANCE_CLEANUP_URL=.*owner\.uri/);
  assert.ok(previewApply.includes("OPSC_PG_ACCEPTANCE_CLEANUP_HOST='${{ steps.neon.outputs.host }}'"), "fixture cleanup must use the same API-resolved preview host");
  const httpStepStart = previewApply.indexOf('Run PostgreSQL HTTP commercial acceptance against isolated Neon');
  const finalizeStepStart = previewApply.indexOf('Finalize Preview acceptance gate', httpStepStart);
  assert.ok(httpStepStart >= 0 && finalizeStepStart > httpStepStart);
  const httpStep = previewApply.slice(httpStepStart, finalizeStepStart);
  assert.match(httpStep, /OPSC_PG_ACCEPTANCE_URL=.*runtime\.uri/);
  assert.match(httpStep, /OPSC_PG_ACCEPTANCE_CLEANUP_URL=.*owner\.uri/);
  assert.doesNotMatch(httpStep, /OPSC_MIGRATION_DATABASE_URL/);
});

test('Preview HTTP acceptance signs with a short-lived isolated HMAC key and revokes it even on failure', () => {
  const prepareStart = previewApply.indexOf('Prepare ephemeral HMAC key for isolated Preview HTTP acceptance');
  const httpStart = previewApply.indexOf('Run PostgreSQL HTTP commercial acceptance against isolated Neon');
  const cleanupStart = previewApply.indexOf('Revoke ephemeral Preview HMAC acceptance key');
  const finalizeStart = previewApply.indexOf('Finalize Preview acceptance gate');
  assert.ok(prepareStart >= 0 && httpStart > prepareStart && cleanupStart > httpStart && finalizeStart > cleanupStart);
  const prepare = previewApply.slice(prepareStart, httpStart);
  const http = previewApply.slice(httpStart, cleanupStart);
  const cleanup = previewApply.slice(cleanupStart, finalizeStart);
  const finalize = previewApply.slice(finalizeStart);
  assert.match(prepare, /openssl rand -hex 32/);
  assert.match(prepare, /context_hmac_keys/);
  assert.match(prepare, /interval '30 minutes'/);
  assert.match(prepare, /OPSC_TENANT_CONTEXT_KEY_JSON/);
  assert.match(prepare, /OPSC_TENANT_CONTEXT_HMAC_KEY/);
  assert.match(prepare, /OPSC_TENANT_CONTEXT_KEY_ID/);
  assert.match(prepare, /add-mask/);
  assert.match(http, /OPSC_PG_ACCEPTANCE_URL=.*runtime\.uri/);
  assert.match(http, /OPSC_PG_ACCEPTANCE_CLEANUP_URL=.*owner\.uri/);
  assert.match(cleanup, /if: always\(\)/);
  assert.match(cleanup, /DELETE FROM opscore_security\.context_hmac_keys WHERE key_id/);
  assert.match(cleanup, /PREVIEW_EPHEMERAL_TENANT_HMAC_CLEANUP=PASS/);
  assert.match(finalize, /steps\.preview_hmac_prepare\.outcome/);
  assert.match(finalize, /steps\.preview_hmac_cleanup\.outcome/);
});
