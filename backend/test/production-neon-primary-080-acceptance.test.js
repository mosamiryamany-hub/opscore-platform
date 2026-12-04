'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { parseTargetUrl, strictTlsConnectionString, validateRuntimeRole, validateMigrationEvidence, EXPECTED } = require('../scripts/production-neon-primary-080-acceptance');

test('manual workflow is restricted to protected main and checks out main explicitly', () => {
  const workflow = fs.readFileSync(path.join(__dirname, '../../.github/workflows/verify-production-migration-080-readonly.yml'), 'utf8');
  assert.match(workflow, /if: github\.ref == 'refs\/heads\/main' && github\.ref_protected/);
  assert.match(workflow, /with:\n\s+ref: main\n\s+persist-credentials: false/);
});

test('accepts only the pinned Neon endpoint host, database, and role', () => {
  const parsed = parseTargetUrl('postgresql://opscore_runtime:secret@ep-example.us-east-2.aws.neon.tech/opscore_acceptance?sslmode=require', 'opscore_runtime', 'ep-example.us-east-2.aws.neon.tech');
  assert.deepEqual(parsed, { host: 'ep-example.us-east-2.aws.neon.tech', database: 'opscore_acceptance', role: 'opscore_runtime' });
});

test('rejects a connection to another endpoint even when database and role match', () => {
  assert.throws(() => parseTargetUrl('postgresql://opscore_runtime:secret@ep-preview.us-east-2.aws.neon.tech/opscore_acceptance', 'opscore_runtime', 'ep-primary.us-east-2.aws.neon.tech'), /NEON_ENDPOINT_HOST_MISMATCH/);
});

test('rejects wrong database and wrong role', () => {
  assert.throws(() => parseTargetUrl('postgresql://opscore_runtime:secret@ep-primary.us-east-2.aws.neon.tech/other', 'opscore_runtime', 'ep-primary.us-east-2.aws.neon.tech'), /NEON_DATABASE_MISMATCH/);
  assert.throws(() => parseTargetUrl('postgresql://neondb_owner:secret@ep-primary.us-east-2.aws.neon.tech/opscore_acceptance', 'opscore_runtime', 'ep-primary.us-east-2.aws.neon.tech'), /NEON_CONNECTION_ROLE_MISMATCH/);
});

test('rejects TLS downgrade URI options and strips accepted sslmode before pg URI parsing', () => {
  for (const mode of ['disable', 'allow', 'prefer', 'no-verify']) {
    assert.throws(() => parseTargetUrl(`postgresql://opscore_runtime:secret@ep-primary.us-east-2.aws.neon.tech/opscore_acceptance?sslmode=${mode}`, 'opscore_runtime', 'ep-primary.us-east-2.aws.neon.tech'), /NEON_TLS_URI_MODE_UNSAFE/);
  }
  assert.throws(() => parseTargetUrl('postgresql://opscore_runtime:secret@ep-primary.us-east-2.aws.neon.tech/opscore_acceptance?sslrootcert=%2Ftmp%2Fbad.pem', 'opscore_runtime', 'ep-primary.us-east-2.aws.neon.tech'), /NEON_TLS_URI_PARAMETER_NOT_ALLOWED/);
  const safe = strictTlsConnectionString('postgresql://opscore_runtime:secret@ep-primary.us-east-2.aws.neon.tech/opscore_acceptance?sslmode=require', 'opscore_runtime', 'ep-primary.us-east-2.aws.neon.tech');
  assert.equal(new URL(safe).searchParams.has('sslmode'), false);
});

test('accepts exact 080, pinned historical canonical ledger fingerprint, and exact live operation set', () => {
  const result = validateMigrationEvidence({
    migrationRows: [{ sha256: EXPECTED.migrationSha256 }],
    canonicalRows: [{ sha256: EXPECTED.canonicalLedgerSha256 }],
    constraintDefinition: "CHECK ((operation = ANY (ARRAY['status_update'::text, 'comment'::text, 'appointment_on_my_way'::text, 'appointment_checkin'::text, 'technician_trail'::text, 'signoff'::text, 'attachment'::text])))",
    constraintValidated: true
  });
  assert.deepEqual(result, {
    migration080LedgerSha256: 'PASS',
    canonical000LedgerFingerprintMatchesPinned: 'PASS',
    technicianTrailOperationSetMatches: 'PASS',
    constraintValidated: 'PASS'
  });
});

test('fails closed on missing or changed ledger fingerprints and any incomplete or wrong constraint', () => {
  const constraint = "CHECK ((operation = ANY (ARRAY['status_update'::text, 'comment'::text, 'appointment_on_my_way'::text, 'appointment_checkin'::text, 'technician_trail'::text, 'signoff'::text, 'attachment'::text])))";
  const migrationRows = [{ sha256: EXPECTED.migrationSha256 }];
  const canonicalRows = [{ sha256: EXPECTED.canonicalLedgerSha256 }];
  assert.throws(() => validateMigrationEvidence({ migrationRows: [], canonicalRows, constraintDefinition: constraint, constraintValidated: true }), /MIGRATION_080_LEDGER_MISMATCH/);
  assert.throws(() => validateMigrationEvidence({ migrationRows, canonicalRows: [{ sha256: '0'.repeat(64) }], constraintDefinition: constraint, constraintValidated: true }), /CANONICAL_000_LEDGER_FINGERPRINT_MISMATCH/);
  assert.throws(() => validateMigrationEvidence({ migrationRows, canonicalRows, constraintDefinition: "CHECK ((operation <> 'technician_trail'))", constraintValidated: true }), /MIGRATION_080_CONSTRAINT_EXPRESSION_MISMATCH/);
  assert.throws(() => validateMigrationEvidence({ migrationRows, canonicalRows, constraintDefinition: "CHECK ((operation = ANY (ARRAY['status_update'::text, 'technician_trail'::text])))", constraintValidated: true }), /MIGRATION_080_CONSTRAINT_OPERATION_SET_MISMATCH/);
  assert.throws(() => validateMigrationEvidence({ migrationRows, canonicalRows, constraintDefinition: constraint.replace("'technician_trail'::text, ", ''), constraintValidated: true }), /MIGRATION_080_CONSTRAINT_OPERATION_SET_MISMATCH/);
  assert.throws(() => validateMigrationEvidence({ migrationRows, canonicalRows, constraintDefinition: constraint, constraintValidated: false }), /MIGRATION_080_CONSTRAINT_NOT_VALIDATED/);
});

test('requires runtime role to have no elevated role memberships', () => {
  assert.equal(validateRuntimeRole({ login: true, superuser: false, bypass_rls: false, create_role: false, create_database: false, neon_superuser_member: false, elevated_membership_count: 0 }), 'PASS');
  assert.throws(() => validateRuntimeRole({ login: true, superuser: false, bypass_rls: false, create_role: false, create_database: false, neon_superuser_member: true, elevated_membership_count: 1 }), /RUNTIME_ROLE_PRIVILEGE_POSTURE_FAILED/);
  assert.throws(() => validateRuntimeRole({ login: true, superuser: false, bypass_rls: false, create_role: false, create_database: false, elevated_membership_count: 0 }), /RUNTIME_ROLE_PRIVILEGE_POSTURE_FAILED/);
});
