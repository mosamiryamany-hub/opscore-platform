'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { Client } = require('pg');

const backendRoot = path.resolve(__dirname, '..');
const migrationDir = path.join(backendRoot, 'sql', 'postgres');
const filename = '081_ci_injected_failure_atomicity.sql';
const migrationPath = path.join(migrationDir, filename);
const runId = String(process.env.GITHUB_RUN_ID || process.pid).replace(/[^0-9]/g, '');
const probeTable = 'opscore_ci_migration_failure_probe_' + runId;
const expectedDatabase = String(process.env.OPSC_MIGRATION_EXPECTED_DATABASE || 'opscore_http_acceptance');
const databaseUrl = String(process.env.OPSC_MIGRATION_DATABASE_URL || '');

async function main() {
  if (process.env.OPSC_MIGRATION_TARGET_CLASS !== 'test' ||
      process.env.OPSC_MIGRATION_CONFIRM_DATABASE !== expectedDatabase ||
      !/^opscore_http_acceptance$/.test(expectedDatabase)) {
    throw new Error('MIGRATION_FAILURE_DRILL_TARGET_NOT_EXACT_DISPOSABLE_DATABASE');
  }
  const parsed = new URL(databaseUrl);
  if (!['127.0.0.1', 'localhost', '::1'].includes(parsed.hostname) ||
      decodeURIComponent(parsed.pathname.slice(1)) !== expectedDatabase) {
    throw new Error('MIGRATION_FAILURE_DRILL_REFUSES_NON_LOCAL_OR_WRONG_DATABASE');
  }
  if (!/^opscore_ci_migration_failure_probe_[0-9]+$/.test(probeTable)) {
    throw new Error('MIGRATION_FAILURE_DRILL_PROBE_IDENTIFIER_INVALID');
  }
  if (fs.existsSync(migrationPath)) {
    throw new Error('MIGRATION_FAILURE_DRILL_TEMP_MIGRATION_ALREADY_EXISTS');
  }

  const sql = [
    '-- Temporary CI-only failure injection. This file is removed in finally.',
    'BEGIN;',
    'CREATE TABLE public.' + probeTable + ' (id integer PRIMARY KEY);',
    'INSERT INTO public.' + probeTable + '(id) VALUES (1);',
    'SELECT 1 / 0;',
    'COMMIT;',
    ''
  ].join('\n');

  let client;
  try {
    fs.writeFileSync(migrationPath, sql, { flag: 'wx', mode: 0o600 });
    const result = spawnSync(process.execPath, [
      path.join(backendRoot, 'scripts', 'apply-postgres-migrations.js'),
      '--apply'
    ], {
      cwd: backendRoot,
      encoding: 'utf8',
      env: {
        ...process.env,
        OPSC_MIGRATION_TARGET_CLASS: 'test',
        OPSC_MIGRATION_EXPECTED_DATABASE: expectedDatabase,
        OPSC_MIGRATION_CONFIRM_DATABASE: expectedDatabase,
        OPSC_PG_SSL_MODE: 'disable'
      },
      timeout: 120000,
      maxBuffer: 4 * 1024 * 1024
    });

    if (result.error) throw result.error;
    if (result.status === 0) {
      throw new Error('MIGRATION_FAILURE_DRILL_UNEXPECTEDLY_SUCCEEDED');
    }
    const output = String(result.stderr || '') + '\n' + String(result.stdout || '');
    if (!output.includes('MIGRATION_APPLY_FAILED:' + filename + ':22012:')) {
      throw new Error('MIGRATION_FAILURE_DRILL_DID_NOT_REACH_INJECTED_DIVISION_BY_ZERO');
    }

    client = new Client({ connectionString: databaseUrl, ssl: false });
    await client.connect();
    const table = await client.query('SELECT to_regclass($1) AS relation', ['public.' + probeTable]);
    const ledger = await client.query(
      'SELECT count(*)::int AS count FROM public.schema_migrations WHERE filename = $1',
      [filename]
    );
    if (table.rows[0].relation !== null || ledger.rows[0].count !== 0) {
      throw new Error('MIGRATION_FAILURE_DRILL_ROLLBACK_INCOMPLETE');
    }
    console.log('MIGRATION_FAILURE_ATOMICITY=PASS');
    console.log('MIGRATION_FAILURE_SQLSTATE=22012');
    console.log('MIGRATION_FAILURE_DDL_ROLLED_BACK=true');
    console.log('MIGRATION_FAILURE_LEDGER_ROW_WRITTEN=false');
    console.log('MIGRATION_FAILURE_TARGET=' + expectedDatabase);
  } finally {
    if (client) await client.end().catch(() => {});
    fs.rmSync(migrationPath, { force: true });
  }
}

main().catch(error => {
  console.error(error && error.message ? error.message : 'MIGRATION_FAILURE_DRILL_FAILED');
  process.exitCode = 1;
});
