'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { parseTargetUrl, validateRuntimeRole, validateMigrationEvidence, EXPECTED } = require('../scripts/production-neon-primary-080-acceptance');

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

test('accepts exact 080, pinned historical canonical ledger fingerprint, and exact live operation set', () => {
  const result = validateMigrationEvidence({
    migrationRows: [{ sha256: EXPECTED.migrationSha256 }],
    canonicalRows: [{ sha256: EXPECTED.canonicalLedgerSha256 }],
    constraintDefinition: "CHECK ((operation = ANY (ARRAY['status_update'::text, 'comment'::text, 'appointment_on_my_way'::text, 'appointment_checkin'::text, 'technician_trail'::text, 'signoff'::text, 'attachment'::text])))"
  });
  assert.deepEqual(result, {
    migration080LedgerSha256: 'PASS',
    canonical000LedgerFingerprintMatchesPinned: 'PASS',
    technicianTrailOperationSetMatches: 'PASS'
  });
});

test('fails closed on missing or changed ledger fingerprints and any incomplete or wrong constraint', () => {
  const constraint = "CHECK ((operation = ANY (ARRAY['status_update'::text, 'comment'::text, 'appointment_on_my_way'::text, 'appointment_checkin'::text, 'technician_trail'::text, 'signoff'::text, 'attachment'::text])))";
  const migrationRows = [{ sha256: EXPECTED.migrationSha256 }];
  const canonicalRows = [{ sha256: EXPECTED.canonicalLedgerSha256 }];
  assert.throws(() => validateMigrationEvidence({ migrationRows: [], canonicalRows, constraintDefinition: constraint }), /MIGRATION_080_LEDGER_MISMATCH/);
  assert.throws(() => validateMigrationEvidence({ migrationRows, canonicalRows: [{ sha256: '0'.repeat(64) }], constraintDefinition: constraint }), /CANONICAL_000_LEDGER_FINGERPRINT_MISMATCH/);
  assert.throws(() => validateMigrationEvidence({ migrationRows, canonicalRows, constraintDefinition: "CHECK ((operation <> 'technician_trail'))" }), /MIGRATION_080_CONSTRAINT_EXPRESSION_MISMATCH/);
  assert.throws(() => validateMigrationEvidence({ migrationRows, canonicalRows, constraintDefinition: "CHECK ((operation = ANY (ARRAY['status_update'::text, 'technician_trail'::text])))" }), /MIGRATION_080_CONSTRAINT_OPERATION_SET_MISMATCH/);
  assert.throws(() => validateMigrationEvidence({ migrationRows, canonicalRows, constraintDefinition: constraint.replace("'technician_trail'::text, ", '') }), /MIGRATION_080_CONSTRAINT_OPERATION_SET_MISMATCH/);
});

test('requires runtime role to have no elevated role memberships', () => {
  assert.equal(validateRuntimeRole({ login: true, superuser: false, bypass_rls: false, create_role: false, create_database: false, elevated_membership_count: 0 }), 'PASS');
  assert.throws(() => validateRuntimeRole({ login: true, superuser: false, bypass_rls: false, create_role: false, create_database: false, elevated_membership_count: 1 }), /RUNTIME_ROLE_PRIVILEGE_POSTURE_FAILED/);
});
