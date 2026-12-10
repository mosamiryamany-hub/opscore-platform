'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { Client } = require('pg');

const backendRoot = path.resolve(__dirname, '..');
const migrationDir = path.join(backendRoot, 'sql', 'postgres');
const migrationRunner = path.join(backendRoot, 'scripts', 'apply-postgres-migrations.js');
const priorTip = '079_forward_repair_security_definer_closure.sql';
const currentTip = '084_transaction_only_signed_rls_context.sql';
const database = 'opscore_upgrade_acceptance';

function target() {
  const raw = String(process.env.OPSC_MIGRATION_DATABASE_URL || '').trim();
  if (process.env.OPSC_MIGRATION_TARGET_CLASS !== 'test'
      || process.env.OPSC_MIGRATION_EXPECTED_DATABASE !== database
      || process.env.OPSC_MIGRATION_CONFIRM_DATABASE !== database
      || !raw) throw new Error('UPGRADE_ACCEPTANCE_TARGET_CONFIRMATION_REQUIRED');
  const url = new URL(raw);
  if (!['127.0.0.1', 'localhost', '::1'].includes(url.hostname)
      || decodeURIComponent(url.pathname.replace(/^\/+/, '')) !== database) {
    throw new Error('UPGRADE_ACCEPTANCE_REFUSES_NONLOCAL_OR_WRONG_DATABASE');
  }
  return raw;
}

function runMigrationPhase(label, url) {
  const result = spawnSync(process.execPath, [migrationRunner, '--apply'], {
    cwd: backendRoot,
    encoding: 'utf8',
    timeout: 180000,
    maxBuffer: 8 * 1024 * 1024,
    env: {
      ...process.env,
      OPSC_MIGRATION_DATABASE_URL: url,
      OPSC_MIGRATION_TARGET_CLASS: 'test',
      OPSC_MIGRATION_EXPECTED_DATABASE: database,
      OPSC_MIGRATION_CONFIRM_DATABASE: database,
      OPSC_PG_SSL_MODE: 'disable'
    }
  });
  if (result.error) throw result.error;
  const output = String(result.stdout || '') + '\n' + String(result.stderr || '');
  if (result.status !== 0 || !output.includes('"status": "APPLIED_AND_VERIFIED"')) {
    throw new Error('UPGRADE_ACCEPTANCE_MIGRATION_PHASE_FAILED:' + label + ':' + output.slice(-5000));
  }
  return output;
}

async function readLedger(url) {
  const client = new Client({ connectionString: url, ssl: false });
  try {
    await client.connect();
    return (await client.query(
      'SELECT count(*)::int AS count, max(filename) AS tip FROM public.schema_migrations'
    )).rows[0];
  } finally {
    await client.end().catch(() => {});
  }
}

async function main() {
  const url = target();
  const files = [
    '080_sync_events_technician_trail.sql',
    '081_attachment_legal_holds.sql',
    '081a_attachment_legal_holds_signed_rls.sql',
    '082_revoke_public_execute_on_app_functions.sql',
    '083_migration_ledger_portable_owner_and_create.sql',
    '084_transaction_only_signed_rls_context.sql'
  ];
  const holdDir = path.join(backendRoot, 'sql', '.opscore-upgrade-hold-' + process.pid);
  if (fs.existsSync(holdDir)) throw new Error('UPGRADE_ACCEPTANCE_HOLD_DIRECTORY_EXISTS');
  fs.mkdirSync(holdDir, { recursive: false });
  const moved = [];
  let prior;
  try {
    for (const filename of files) {
      const source = path.join(migrationDir, filename);
      if (!fs.existsSync(source)) throw new Error('UPGRADE_ACCEPTANCE_MIGRATION_MISSING:' + filename);
      const held = path.join(holdDir, filename);
      fs.renameSync(source, held);
      moved.push({ source, held });
    }

    runMigrationPhase('prior-release-079', url);
    prior = await readLedger(url);
    if (prior.tip !== priorTip) {
      throw new Error('UPGRADE_ACCEPTANCE_PRIOR_RELEASE_STATE_INVALID:' + JSON.stringify(prior));
    }
    const seed = new Client({ connectionString: url, ssl: false });
    try {
      await seed.connect();
      await seed.query(
        'INSERT INTO public.organizations(id,name,created_at) VALUES($1,$2,$3)',
        ['upgrade-preservation-fixture', 'Prior Release Preservation Fixture', '2026-12-05T00:00:00.000Z']
      );
    } finally {
      await seed.end().catch(() => {});
    }
  } finally {
    for (const item of moved.reverse()) {
      if (fs.existsSync(item.held)) fs.renameSync(item.held, item.source);
    }
    fs.rmSync(holdDir, { recursive: true, force: true });
  }

  runMigrationPhase('upgrade-079-to-084', url);
  const upgraded = await readLedger(url);
  if (upgraded.tip !== currentTip) {
    throw new Error('UPGRADE_ACCEPTANCE_CURRENT_STATE_INVALID:' + JSON.stringify(upgraded));
  }
  const verify = new Client({ connectionString: url, ssl: false });
  let preserved;
  try {
    await verify.connect();
    preserved = (await verify.query(
      'SELECT id,name,created_at FROM public.organizations WHERE id=$1',
      ['upgrade-preservation-fixture']
    )).rows[0];
  } finally {
    await verify.end().catch(() => {});
  }
  if (!preserved || preserved.name !== 'Prior Release Preservation Fixture'
      || preserved.created_at !== '2026-12-05T00:00:00.000Z') {
    throw new Error('UPGRADE_ACCEPTANCE_PRIOR_DATA_NOT_PRESERVED:' + JSON.stringify(preserved || null));
  }
  process.stdout.write(JSON.stringify({
    schemaVersion: 'opscore.postgres-upgrade-path-acceptance.v1',
    status: 'PASS',
    database,
    priorRelease: { migrationTip: priorTip, migrationRows: prior.count },
    upgradedRelease: { migrationTip: currentTip, migrationRows: upgraded.count },
    appliedUpgradeMigrations: files,
    preservedPriorReleaseData: { table: 'organizations', id: preserved.id, name: preserved.name },
    productionTouched: false,
    note: 'Disposable PostgreSQL 18 database only; no production connection is permitted.'
  }, null, 2) + '\n');
}

main().catch(error => {
  process.stderr.write(String(error && error.stack || error) + '\n');
  process.exitCode = 1;
});
