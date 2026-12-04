#!/usr/bin/env node
'use strict';

// Narrow, read-only post-Migration-080 acceptance against the exact Neon Primary
// endpoint URIs resolved by Neon Management API for the pinned project/branch.
const { Client } = require('pg');

const EXPECTED = Object.freeze({
  projectId: 'summer-leaf-18448271',
  branchId: 'br-proud-salad-bcshhdap',
  database: 'opscore_acceptance',
  runtimeRole: 'opscore_runtime',
  ownerRole: 'neondb_owner',
  migration: '080_sync_events_technician_trail.sql',
  migrationSha256: '2b0d254eb123cb51fd4996e036e0ca4d9684447cd53e2d99659953d98029f442',
  // Pinned Production ledger value, not the current source-file digest.
  canonicalLedgerSha256: 'be710b3fefe78005a6fb613ed9cf236cf0b777f2e601ca968a99947bcc15cc6c',
  operations: Object.freeze([
    'status_update', 'comment', 'appointment_on_my_way', 'appointment_checkin',
    'technician_trail', 'signoff', 'attachment'
  ])
});

function parseTargetUrl(raw, expectedRole, expectedHost) {
  if (typeof raw !== 'string' || !raw.trim()) throw new Error('CONNECTION_URI_REQUIRED');
  let url;
  try { url = new URL(raw); } catch { throw new Error('CONNECTION_URI_INVALID'); }
  if (!['postgres:', 'postgresql:'].includes(url.protocol)) throw new Error('CONNECTION_URI_SCHEME_INVALID');
  const database = decodeURIComponent(url.pathname.replace(/^\//, ''));
  const role = decodeURIComponent(url.username);
  if (!url.hostname || url.hostname !== expectedHost) throw new Error('NEON_ENDPOINT_HOST_MISMATCH');
  if (database !== EXPECTED.database) throw new Error('NEON_DATABASE_MISMATCH');
  if (role !== expectedRole) throw new Error('NEON_CONNECTION_ROLE_MISMATCH');
  return { host: url.hostname, database, role };
}

function validateRuntimeRole(row) {
  const safe = row && row.login === true && row.superuser === false &&
    row.bypass_rls === false && row.create_role === false &&
    row.create_database === false && Number(row.elevated_membership_count) === 0;
  if (!safe) throw new Error('RUNTIME_ROLE_PRIVILEGE_POSTURE_FAILED');
  return 'PASS';
}

function validateOperationConstraint(constraintDefinition) {
  const definition = String(constraintDefinition || '').trim();
  const match = definition.match(/^CHECK\s*\(\s*\(\s*operation\s*=\s*ANY\s*\(\s*ARRAY\s*\[([\s\S]*?)\]\s*\)\s*\)\s*\)$/i);
  if (!match) throw new Error('MIGRATION_080_CONSTRAINT_EXPRESSION_MISMATCH');
  const actual = match[1].split(',').map(token => {
    const item = token.trim().match(/^'([a-z0-9_]+)'::text$/i);
    if (!item) throw new Error('MIGRATION_080_CONSTRAINT_EXPRESSION_MISMATCH');
    return item[1];
  });
  const expected = [...EXPECTED.operations];
  if (actual.length !== expected.length || new Set(actual).size !== actual.length ||
      actual.some((value, index) => value !== expected[index])) {
    throw new Error('MIGRATION_080_CONSTRAINT_OPERATION_SET_MISMATCH');
  }
  return 'PASS';
}

function validateMigrationEvidence({ migrationRows, canonicalRows, constraintDefinition }) {
  const migration = Array.isArray(migrationRows) ? migrationRows[0] : null;
  const canonical = Array.isArray(canonicalRows) ? canonicalRows[0] : null;
  if (!migration || String(migration.sha256 || '').toLowerCase() !== EXPECTED.migrationSha256) {
    throw new Error('MIGRATION_080_LEDGER_MISMATCH');
  }
  if (!canonical || String(canonical.sha256 || '').toLowerCase() !== EXPECTED.canonicalLedgerSha256) {
    throw new Error('CANONICAL_000_LEDGER_FINGERPRINT_MISMATCH');
  }
  validateOperationConstraint(constraintDefinition);
  return {
    migration080LedgerSha256: 'PASS',
    canonical000LedgerFingerprintMatchesPinned: 'PASS',
    technicianTrailOperationSetMatches: 'PASS'
  };
}

async function readOnly(url, expectedRole, expectedHost, callback) {
  parseTargetUrl(url, expectedRole, expectedHost);
  const client = new Client({
    connectionString: url,
    ssl: { rejectUnauthorized: true },
    connectionTimeoutMillis: 15000,
    statement_timeout: 15000,
    query_timeout: 17000,
    application_name: 'opscore-migration-080-readonly-acceptance'
  });
  let connected = false;
  let inTransaction = false;
  try {
    await client.connect();
    connected = true;
    await client.query('BEGIN READ ONLY');
    inTransaction = true;
    const identity = await client.query('SELECT current_database() AS database_name, current_user AS role_name');
    const row = identity.rows[0] || {};
    if (row.database_name !== EXPECTED.database || row.role_name !== expectedRole) {
      throw new Error('CONNECTED_DATABASE_OR_ROLE_MISMATCH');
    }
    return await callback(client);
  } finally {
    if (inTransaction) {
      try { await client.query('ROLLBACK'); }
      catch { throw new Error('READ_ONLY_TRANSACTION_ROLLBACK_FAILED'); }
    }
    if (connected) await client.end();
  }
}

async function main() {
  const projectId = process.env.OPSC_EXPECTED_NEON_PROJECT_ID;
  const branchId = process.env.OPSC_EXPECTED_NEON_BRANCH_ID;
  const runtimeUrl = process.env.OPSC_PRIMARY_RUNTIME_URL;
  const ownerUrl = process.env.OPSC_PRIMARY_OWNER_URL;
  if (projectId !== EXPECTED.projectId || branchId !== EXPECTED.branchId) {
    throw new Error('EXPECTED_NEON_PRIMARY_IDENTITY_MISMATCH');
  }
  if (!runtimeUrl || !ownerUrl) throw new Error('NEON_PRIMARY_CONNECTION_URIS_REQUIRED');
  const runtimeParsed = new URL(runtimeUrl);
  const ownerParsed = new URL(ownerUrl);
  if (runtimeParsed.hostname !== ownerParsed.hostname) throw new Error('RUNTIME_OWNER_ENDPOINT_HOST_MISMATCH');

  const runtime = await readOnly(runtimeUrl, EXPECTED.runtimeRole, runtimeParsed.hostname, async client => {
    const r = await client.query(`
      SELECT r.rolcanlogin AS login, r.rolsuper AS superuser,
             r.rolbypassrls AS bypass_rls, r.rolcreaterole AS create_role,
             r.rolcreatedb AS create_database,
             (SELECT count(*)::int
                FROM pg_roles elevated
               WHERE (elevated.rolsuper OR elevated.rolbypassrls OR
                      elevated.rolcreaterole OR elevated.rolcreatedb)
                 AND pg_has_role(r.oid, elevated.oid, 'MEMBER')
             ) AS elevated_membership_count
        FROM pg_roles r WHERE r.rolname = current_user
    `);
    validateRuntimeRole(r.rows[0] || {});
    return { database: EXPECTED.database, role: EXPECTED.runtimeRole, leastPrivilege: 'PASS', elevatedMembershipCount: 0 };
  });

  const owner = await readOnly(ownerUrl, EXPECTED.ownerRole, ownerParsed.hostname, async client => {
    const migrationRows = (await client.query(
      'SELECT sha256 FROM public.schema_migrations WHERE filename = $1',
      [EXPECTED.migration]
    )).rows;
    const canonicalRows = (await client.query(
      'SELECT sha256 FROM public.schema_migrations WHERE filename = $1',
      ['000_canonical_schema.sql']
    )).rows;
    const constraint = await client.query(`
      SELECT pg_get_constraintdef(c.oid) AS definition
        FROM pg_constraint c
        JOIN pg_class t ON t.oid = c.conrelid
        JOIN pg_namespace n ON n.oid = t.relnamespace
       WHERE n.nspname = 'public' AND t.relname = 'sync_events'
         AND c.conname = 'sync_events_operation_check' AND c.contype = 'c'
    `);
    const checks = validateMigrationEvidence({
      migrationRows,
      canonicalRows,
      constraintDefinition: constraint.rows[0] && constraint.rows[0].definition
    });
    const count = await client.query('SELECT count(*)::int AS ledger_rows FROM public.schema_migrations');
    return {
      database: EXPECTED.database,
      role: EXPECTED.ownerRole,
      ledgerRows: count.rows[0].ledger_rows,
      checks,
      fullMigrationLedgerParity: 'NOT_EVALUATED'
    };
  });

  process.stdout.write(JSON.stringify({
    schemaVersion: 'opscore.neon-primary-migration-080-readonly.v1',
    status: 'PASS',
    scope: 'READ_ONLY_MIGRATION_080_AND_PINNED_HISTORICAL_000_LEDGER_FINGERPRINT',
    projectId: EXPECTED.projectId,
    branchId: EXPECTED.branchId,
    database: EXPECTED.database,
    endpointHostMatch: true,
    runtime,
    owner,
    writesPerformed: false,
    migrationsApplied: 0,
    deploymentPerformed: false
  }, null, 2) + '\n');
}

if (require.main === module) {
  main().catch(error => {
    const reason = /^[A-Z0-9_:-]{1,120}$/.test(String(error && error.message || ''))
      ? String(error.message) : 'READ_ONLY_ACCEPTANCE_FAILED';
    process.stderr.write(JSON.stringify({ schemaVersion: 'opscore.neon-primary-migration-080-readonly.v1', status: 'FAIL', reason, writesPerformed: false }) + '\n');
    process.exitCode = 1;
  });
}

module.exports = { parseTargetUrl, validateRuntimeRole, validateMigrationEvidence, EXPECTED };
