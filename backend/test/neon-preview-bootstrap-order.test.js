'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..', '..');
const workflow = fs.readFileSync(path.join(ROOT, '.github/workflows/apply-preview-migrations.yml'), 'utf8');

test('Preview manual acceptance verifies existing migration-owner capabilities without mutating the role', () => {
  const bootstrapStart = workflow.indexOf('name: Bootstrap Neon Preview migration privileges and verify existing owner role');
  const diagnosisStart = workflow.indexOf('name: Diagnose the three migration connections (masked identity evidence)');
  const migrationStart = workflow.indexOf('name: Dry-run migrations on Preview');
  assert.ok(bootstrapStart >= 0 && diagnosisStart > bootstrapStart && migrationStart > diagnosisStart);

  const bootstrap = workflow.slice(bootstrapStart, diagnosisStart);
  assert.match(bootstrap, /if: github\.event_name == 'workflow_dispatch'/);
  assert.match(bootstrap, /current_user <> 'opscore_owner'/);
  assert.match(bootstrap, /CREATE ROLE neondb_owner WITH LOGIN NOSUPERUSER BYPASSRLS CREATEDB CREATEROLE/);
  assert.match(bootstrap, /migration_role\.rolcanlogin IS NOT TRUE/);
  assert.match(bootstrap, /migration_role\.rolsuper IS NOT FALSE/);
  assert.match(bootstrap, /migration_role\.rolbypassrls IS NOT TRUE/);
  assert.match(bootstrap, /migration_role\.rolcreatedb IS NOT TRUE/);
  assert.match(bootstrap, /migration_role\.rolcreaterole IS NOT TRUE/);
  assert.match(bootstrap, /has_schema_privilege\('neondb_owner','public','CREATE'\)/);
  assert.match(bootstrap, /has_schema_privilege\('neondb_owner','public','USAGE'\)/);
  assert.match(bootstrap, /has_database_privilege\('neondb_owner',current_database\(\),'CREATE'\)/);
  assert.match(bootstrap, /PREVIEW_MIGRATION_OWNER_PRIVILEGES_INVALID/);
  assert.doesNotMatch(bootstrap, /ALTER ROLE neondb_owner/);
  assert.doesNotMatch(bootstrap, /render-preview-migration-role-password-sql\.js/);
  assert.doesNotMatch(bootstrap, /GRANT (?:CREATE|ALL PRIVILEGES).*TO neondb_owner/);
  assert.match(bootstrap, /MIGRATION_URI="\$\(cat "\$RUNNER_TEMP\/owner\.uri"\)"/);
  assert.match(bootstrap, /current_user <> 'neondb_owner'/);
  assert.match(bootstrap, /PREVIEW_MIGRATION_LOGIN_ROLE_MUST_BE_NEONDB_OWNER/);
  assert.match(bootstrap, /NEON_MIGRATION_OWNER_ROLE=PASS/);

  const diagnosis = workflow.slice(diagnosisStart, migrationStart);
  assert.match(diagnosis, /for f in owner runtime bootstrap/);
  assert.match(diagnosis, /CONNECTION_URI="\$URI" python3 -c 'import os;from urllib\.parse import urlsplit;print\(urlsplit\(os\.environ\["CONNECTION_URI"\]\)\.hostname\)'/);
  assert.doesNotMatch(diagnosis, /urlsplit\('\$URI'\)/);
  assert.match(diagnosis, /NEON_PREVIEW_CONNECTION_DIAGNOSTIC=PASS/);
});
