'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const root = path.resolve(__dirname, '..', '..');
const workflowPath = path.join(root, '.github/workflows/opscore-scheduled-encrypted-postgres-backup.yml');
const restoreScriptPath = path.join(root, 'backend', 'scripts', 'verify-encrypted-postgres-backup-restore.js');
const workflow = fs.readFileSync(workflowPath, 'utf8');
const restoreScript = fs.readFileSync(restoreScriptPath, 'utf8');

test('scheduled PostgreSQL backup runs only from the protected main workflow context', () => {
  assert.match(workflow, /schedule:\s*\n\s+- cron: '40 2 \* \* \*'/);
  assert.match(workflow, /github\.event_name == 'schedule'/);
  assert.match(workflow, /github\.ref == 'refs\/heads\/main'/);
  assert.match(workflow, /I_AUTHORIZE_ONE_PRODUCTION_BACKUP/);
  assert.match(workflow, /vars\.OPSC_BACKUP_AUTORUN_ENABLED == 'true'/);
  assert.match(workflow, /OPSC_BACKUP_AUTORUN_ENABLED: \$\{\{ vars\.OPSC_BACKUP_AUTORUN_ENABLED \}\}/);
  assert.match(workflow, /permissions:\s*\n\s+contents: read/);
  assert.match(workflow, /cancel-in-progress: false/);
  assert.match(workflow, /environment:\s*\n\s+name: production-backup/);
});

test('backup runner pins Node 22 and installs PostgreSQL 18 client before any source probe', () => {
  const nodeSetup = workflow.indexOf('Set up Node.js 22.23.4 for backup tooling');
  const postgresClient = workflow.indexOf('Install PostgreSQL 18 client');
  const identityProbe = workflow.indexOf('Validate required backup and B2 credentials');
  assert.ok(nodeSetup >= 0 && postgresClient > nodeSetup && identityProbe > postgresClient);
  assert.ok(workflow.includes("node-version: '22.23.4'"));
  assert.match(workflow, /pg_dump --version/);
  assert.match(workflow, /pg_restore --version/);
});

test('scheduled backup requires encrypted PostgreSQL and B2 credentials without logging secret values', () => {
  for (const name of ['OPSC_BACKUP_DATABASE_URL','OPSC_BACKUP_ENCRYPTION_KEY','OPSC_BACKUP_B2_APPLICATION_KEY_ID','OPSC_BACKUP_B2_APPLICATION_KEY','OPSC_BACKUP_B2_REGION','OPSC_BACKUP_B2_BUCKET_NAME','OPSC_BACKUP_B2_S3_ENDPOINT_URL']) {
    assert.ok(workflow.includes(name), 'missing required secret reference: ' + name);
  }
  assert.match(workflow, /NODE_ENV: production/);
  assert.match(workflow, /PGSSLROOTCERT: system/);
  assert.match(workflow, /PGSSLMODE: verify-full/);
  assert.match(workflow, /vars\.OPSC_BACKUP_EXPECTED_HOST/);
  assert.match(workflow, /vars\.OPSC_BACKUP_EXPECTED_DATABASE/);
  assert.match(workflow, /vars\.OPSC_BACKUP_EXPECTED_ROLE/);
  assert.match(workflow, /BACKUP_DATABASE_HOST_IDENTITY_MISMATCH/);
  assert.match(workflow, /BACKUP_DATABASE_NAME_IDENTITY_MISMATCH/);
  assert.match(workflow, /BACKUP_DATABASE_ROLE_IDENTITY_MISMATCH/);
  assert.match(workflow, /BACKUP_DATABASE_ROLE_MUST_BYPASS_RLS/);
});

test('remote backup is immutable and verifies the exact B2 version before restoring', () => {
  assert.match(workflow, /get-bucket-versioning/);
  assert.match(workflow, /get-object-lock-configuration/);
  assert.match(workflow, /--object-lock-mode GOVERNANCE/);
  assert.match(workflow, /--object-lock-retain-until-date/);
  assert.match(workflow, /LOCAL_MD5_B64=\"\$\(openssl dgst -md5 -binary \"\$LOCAL_FILE\" \| base64 -w0\)\"/);
  assert.match(workflow, /--content-md5 \"\$LOCAL_MD5_B64\"/);
  assert.match(workflow, /AWS_REQUEST_CHECKSUM_CALCULATION: when_required/);
  assert.doesNotMatch(workflow, /AWS_RESPONSE_CHECKSUM_VALIDATION/);
  assert.match(workflow, /B2_BACKUP_VERSION_ID_MISSING/);
  assert.ok(workflow.includes('--version-id "$VERSION_ID"'));
  assert.match(workflow, /B2_BACKUP_VERSION_ID_MISMATCH/);
  assert.match(workflow, /B2_BACKUP_READBACK_SHA256_MISMATCH/);
  assert.match(workflow, /decryptFile/);
  assert.match(workflow, /verify-encrypted-postgres-backup-restore\.js/);
  assert.match(workflow, /restoreSourceObjectVersionId:\$version/);
  assert.doesNotMatch(workflow, /s3api delete-object/);
});

test('exact downloaded B2 archive is fully restored into a disposable PostgreSQL 18 plus PostGIS and pgvector target', () => {
  execFileSync(process.execPath, ['--check', restoreScriptPath], { stdio: 'pipe' });
  assert.match(restoreScript, /backend\/docker\/postgres\/Dockerfile/);
  assert.match(restoreScript, /PostgreSQL 18/);
  assert.match(restoreScript, /pg_restore/);
  assert.match(restoreScript, /--no-owner/);
  assert.match(restoreScript, /--no-acl/);
  assert.match(restoreScript, /--exit-on-error/);
  assert.match(restoreScript, /B2_BACKUP_FULL_RESTORE_FAILED/);
  assert.match(restoreScript, /schema_migrations/);
  assert.match(restoreScript, /pgcrypto/);
  assert.match(restoreScript, /postgis/);
  assert.match(restoreScript, /vector/);
  assert.match(restoreScript, /finally/);
  assert.match(restoreScript, /docker.*rm/);
  assert.match(restoreScript, /restoreDrill: 'PASS'/);
  assert.match(restoreScript, /productionRpoRto: 'NOT_CERTIFIED'/);
});

test('evidence distinguishes an actual disposable restore from production RPO/RTO certification', () => {
  assert.match(workflow, /fullRestoreDrill:\$restore\.restoreDrill/);
  assert.match(workflow, /restoreTarget:\$restore\.target/);
  assert.match(workflow, /productionRpoRto:\$restore\.productionRpoRto/);
});
