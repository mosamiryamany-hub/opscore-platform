'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { renderPreviewMigrationRolePasswordSql } = require('../scripts/render-preview-migration-role-password-sql');

const ROOT = path.resolve(__dirname, '..', '..');
const workflow = fs.readFileSync(path.join(ROOT, '.github/workflows/apply-preview-migrations.yml'), 'utf8');

function uriFor(role, password) {
  return `postgresql://${encodeURIComponent(role)}:${encodeURIComponent(password)}@ep-preview.c-15.us-east-1.aws.neon.tech/opscore_acceptance?sslmode=verify-full&channel_binding=require`;
}

test('preview password SQL is literal-safe and supports arbitrary URI-decoded passwords', () => {
  const password = "x$opscore_preview_migration_password$'; DROP ROLE neondb_owner; --\\tail";
  const sql = renderPreviewMigrationRolePasswordSql(uriFor('neondb_owner', password));
  assert.match(sql, /^ALTER ROLE neondb_owner PASSWORD \$opscore_preview_migration_password_1\$/);
  assert.equal(sql, `ALTER ROLE neondb_owner PASSWORD $opscore_preview_migration_password_1$${password}$opscore_preview_migration_password_1$;\n`);
});

test('preview password SQL rejects wrong role, protocol, missing password and malformed percent encoding', () => {
  assert.throws(() => renderPreviewMigrationRolePasswordSql(uriFor('opscore_owner', 'fake')), /ROLE_IDENTITY_INVALID/);
  assert.throws(() => renderPreviewMigrationRolePasswordSql(uriFor('neondb_owner', '')), /PASSWORD_REQUIRED/);
  assert.throws(() => renderPreviewMigrationRolePasswordSql(uriFor('neondb_owner', 'fake').replace('postgresql://', 'https://')), /ROLE_IDENTITY_INVALID/);
  assert.throws(() => renderPreviewMigrationRolePasswordSql('postgresql://neondb_owner:%ZZ@host/db'), /URI_INVALID|PASSWORD_ENCODING_INVALID/);
});

test('Preview manual acceptance reconciles migration credentials before testing each login', () => {
  const bootstrapStart = workflow.indexOf('name: Bootstrap Neon Preview migration privileges and reconcile role credentials from the dedicated admin connection');
  const diagnosisStart = workflow.indexOf('name: Diagnose the three migration connections (masked identity evidence)');
  const migrationStart = workflow.indexOf('name: Dry-run migrations on Preview');
  assert.ok(bootstrapStart >= 0 && diagnosisStart > bootstrapStart && migrationStart > diagnosisStart);

  const bootstrap = workflow.slice(bootstrapStart, diagnosisStart);
  assert.match(bootstrap, /if: github\.event_name == 'workflow_dispatch'/);
  assert.match(bootstrap, /OPSC_MIGRATION_DATABASE_URL|owner\.uri/);
  assert.match(bootstrap, /node backend\/scripts\/render-preview-migration-role-password-sql\.js/);
  assert.doesNotMatch(bootstrap, /python3 backend\/scripts\/render-preview-migration-role-password-sql\.js/);
  assert.match(bootstrap, /\|\s*psql "\$PGURI"/);
  assert.match(bootstrap, /current_user <> 'opscore_owner'/);
  assert.match(bootstrap, /CREATE ROLE neondb_owner/);
  assert.match(bootstrap, /ALTER ROLE neondb_owner WITH LOGIN BYPASSRLS CREATEDB CREATEROLE/);
  assert.doesNotMatch(bootstrap, /ALTER ROLE neondb_owner WITH LOGIN NOSUPERUSER/);
  assert.match(bootstrap, /migration_role\.rolsuper IS NOT FALSE/);
  assert.match(bootstrap, /migration_role\.rolbypassrls IS NOT TRUE/);
  assert.match(bootstrap, /migration_role\.rolcreatedb IS NOT TRUE/);
  assert.match(bootstrap, /migration_role\.rolcreaterole IS NOT TRUE/);
  const createRoleAt = bootstrap.indexOf('CREATE ROLE neondb_owner');
  const firstSqlEndAt = bootstrap.indexOf('          SQL\n', createRoleAt);
  const roleReconcileAt = bootstrap.indexOf('ALTER ROLE neondb_owner');
  const passwordSyncAt = bootstrap.indexOf('render-preview-migration-role-password-sql.js');
  const privilegesSqlAt = bootstrap.indexOf('psql "$PGURI" -v ON_ERROR_STOP=1 -q <<\'SQL\'', passwordSyncAt);
  assert.ok(createRoleAt < firstSqlEndAt && firstSqlEndAt < roleReconcileAt && roleReconcileAt < passwordSyncAt && passwordSyncAt < privilegesSqlAt);
  assert.match(bootstrap.slice(privilegesSqlAt), /GRANT CREATE ON DATABASE opscore_acceptance TO neondb_owner/);
  assert.match(bootstrap, /NEON_PREVIEW_ROLE_PASSWORD_RECONCILIATION=PASS/);
  assert.match(bootstrap, /PREVIEW_MIGRATION_BOOTSTRAP_PRIVILEGES=PASS/);

  const diagnosis = workflow.slice(diagnosisStart, migrationStart);
  assert.match(diagnosis, /for f in owner runtime bootstrap/);
  assert.match(diagnosis, /CONNECTION_URI="\$URI" python3 -c 'import os;from urllib\.parse import urlsplit;print\(urlsplit\(os\.environ\["CONNECTION_URI"\]\)\.hostname\)'/);
  assert.doesNotMatch(diagnosis, /urlsplit\('\$URI'\)/);
  assert.match(diagnosis, /NEON_PREVIEW_CONNECTION_DIAGNOSTIC=PASS/);
});
