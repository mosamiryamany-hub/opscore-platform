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

test('accepts exact 080 and unchanged canonical ledger plus active operation constraint', () => {
  const result = validateMigrationEvidence({
    migrationRows: [{ sha256: EXPECTED.migrationSha256 }],
    canonicalRows: [{ sha256: EXPECTED.canonicalSha256 }],
    constraintDefinition: "CHECK ((operation = ANY (ARRAY['status_update'::text, 'technician_trail'::text])))"
  });
  assert.deepEqual(result, { migration080: 'PASS', canonical000Unchanged: 'PASS', technicianTrailConstraint: 'PASS' });
});

test('fails closed on missing migration, changed canonical checksum, or missing constraint', () => {
  assert.throws(() => validateMigrationEvidence({ migrationRows: [], canonicalRows: [{ sha256: EXPECTED.canonicalSha256 }], constraintDefinition: 'CHECK (true)' }), /MIGRATION_080_LEDGER_MISMATCH/);
  assert.throws(() => validateMigrationEvidence({ migrationRows: [{ sha256: EXPECTED.migrationSha256 }], canonicalRows: [{ sha256: '0'.repeat(64) }], constraintDefinition: 'technician_trail' }), /CANONICAL_000_LEDGER_CHANGED_OR_MISMATCHED/);
  assert.throws(() => validateMigrationEvidence({ migrationRows: [{ sha256: EXPECTED.migrationSha256 }], canonicalRows: [{ sha256: EXPECTED.canonicalSha256 }], constraintDefinition: 'CHECK (operation = ANY (...))' }), /MIGRATION_080_CONSTRAINT_NOT_ACTIVE/);
});

test('requires runtime role to have no elevated role memberships', () => {
  assert.equal(validateRuntimeRole({ login: true, superuser: false, bypass_rls: false, create_role: false, create_database: false, elevated_membership_count: 0 }), 'PASS');
  assert.throws(() => validateRuntimeRole({ login: true, superuser: false, bypass_rls: false, create_role: false, create_database: false, elevated_membership_count: 1 }), /RUNTIME_ROLE_PRIVILEGE_POSTURE_FAILED/);
});
