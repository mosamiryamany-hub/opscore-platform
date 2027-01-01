'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const drillStartedAtMs = Date.now();

const input = process.argv[2];
if (!input) {
  process.stderr.write('BACKUP_RESTORE_ARCHIVE_REQUIRED\n');
  process.exit(2);
}

const archive = fs.realpathSync(input);
const stat = fs.lstatSync(archive);
if (!stat.isFile() || stat.size < 1) {
  process.stderr.write('BACKUP_RESTORE_ARCHIVE_INVALID\n');
  process.exit(2);
}

const runId = String(process.env.GITHUB_RUN_ID || process.pid).replace(/[^A-Za-z0-9_-]/g, '');
const image = 'opscore-postgres-backup-restore:' + runId;
const container = 'opscore-postgres-backup-restore-' + runId;
const password = crypto.randomBytes(32).toString('hex');
const port = String(20000 + crypto.randomInt(0, 20000));
const tlsDir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'opscore-restore-tls-'));
const serverCertificate = path.join(tlsDir, 'postgres-server.crt');
const serverPrivateKey = path.join(tlsDir, 'postgres-server.key');
const pgEnv = {
  ...process.env,
  PGPASSWORD: password,
  PGSSLMODE: 'verify-full',
  PGSSLROOTCERT: serverCertificate
};
let imageBuilt = false;
let containerStarted = false;

function run(command, args, options = {}) {
  const result = spawnSync(command, args, {
    encoding: 'utf8',
    env: options.env || process.env,
    timeout: options.timeout || 120000,
    maxBuffer: 4 * 1024 * 1024,
    windowsHide: true
  });
  if (result.error || result.status !== 0) {
    const stderr = String(result.stderr || '').replace(/password\s*=\s*\S+/ig, 'password=[REDACTED]');
    throw new Error(options.code || command.toUpperCase().replace(/[^A-Z0-9]/g, '_') + '_FAILED' + (result.status === null ? '' : ':' + result.status) + (stderr.trim() ? ':' + stderr.trim().slice(-1200) : ''));
  }
  return String(result.stdout || '').trim();
}

function sleepMs(ms) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    // Busy-wait is avoided: use spawnSync with node -e for portable delay without relying on /bin/sleep PATH.
    spawnSync(process.execPath, ['-e', 'Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,' + Math.min(ms, 2000) + ')'], {
      encoding: 'utf8',
      timeout: Math.min(ms, 2000) + 1000,
      windowsHide: true
    });
    if (ms <= 2000) break;
    ms -= 2000;
  }
}

function waitForPostgres() {
  const maxAttempts = 90;
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const ready = spawnSync('pg_isready', ['--host', '127.0.0.1', '--port', port, '--username', 'postgres', '--dbname', 'postgres'], {
      encoding: 'utf8',
      env: pgEnv,
      timeout: 5000,
      windowsHide: true
    });
    if (ready.status === 0) return;
    // Prefer SELECT 1 once the socket accepts connections but auth is still warming up.
    const probe = spawnSync('psql', [
      '--host', '127.0.0.1', '--port', port, '--username', 'postgres', '--dbname', 'postgres',
      '-X', '-A', '-t', '-c', 'SELECT 1'
    ], { encoding: 'utf8', env: pgEnv, timeout: 5000, windowsHide: true });
    if (probe.status === 0 && String(probe.stdout || '').trim() === '1') return;
    sleepMs(2000);
  }
  let logs = '';
  try {
    const logResult = spawnSync('docker', ['logs', '--tail', '80', container], {
      encoding: 'utf8', timeout: 15000, windowsHide: true
    });
    logs = [logResult.stdout, logResult.stderr].filter(Boolean).join(' ');
  } catch (error) {
    logs = String(error && error.message || 'DOCKER_LOG_CAPTURE_FAILED');
  }
  try {
    const inspect = spawnSync('docker', [
      'inspect', '--format', '{{.State.Status}} exit={{.State.ExitCode}} error={{.State.Error}}', container
    ], { encoding: 'utf8', timeout: 10000, windowsHide: true });
    logs += ' container_state=' + [inspect.stdout, inspect.stderr].filter(Boolean).join(' ').trim();
  } catch (_) {}
  throw new Error('B2_BACKUP_RESTORE_TARGET_NOT_READY:' + String(logs).replace(/\s+/g, ' ').trim().slice(-800));
}

function main() {
  fs.mkdirSync(tlsDir, { recursive: true, mode: 0o700 });
  run('openssl', [
    'req', '-x509', '-newkey', 'rsa:2048', '-sha256', '-nodes', '-days', '1',
    '-keyout', serverPrivateKey,
    '-out', serverCertificate,
    '-subj', '/CN=localhost',
    '-addext', 'basicConstraints=critical,CA:TRUE',
    '-addext', 'keyUsage=critical,digitalSignature,keyEncipherment,keyCertSign',
    '-addext', 'extendedKeyUsage=serverAuth',
    '-addext', 'subjectAltName=DNS:localhost,IP:127.0.0.1'
  ], { timeout: 60000, code: 'B2_BACKUP_RESTORE_TLS_CERT_GENERATION_FAILED' });
  fs.chmodSync(serverCertificate, 0o644);
  fs.chmodSync(serverPrivateKey, 0o600);

  run('docker', ['build', '--file', 'backend/docker/postgres/Dockerfile', '--tag', image, 'backend/docker/postgres'], {
    timeout: 15 * 60 * 1000,
    code: 'B2_BACKUP_RESTORE_IMAGE_BUILD_FAILED'
  });
  imageBuilt = true;

  run('docker', [
    'run', '--detach', '--name', container,
    '--publish', '127.0.0.1:' + port + ':5432',
    '--env', 'POSTGRES_USER=postgres',
    '--env', 'POSTGRES_PASSWORD=' + password,
    '--env', 'POSTGRES_DB=postgres',
    '--mount', 'type=bind,src=' + tlsDir + ',dst=/run/secrets,readonly',
    image
  ], { timeout: 60000, code: 'B2_BACKUP_RESTORE_CONTAINER_START_FAILED' });
  containerStarted = true;
  waitForPostgres();

  const adminArgs = ['--host', '127.0.0.1', '--port', port, '--username', 'postgres', '--dbname', 'postgres', '-X', '-v', 'ON_ERROR_STOP=1'];
  const rolesSql = [
    'DO $roles$',
    'DECLARE role_name text;',
    'BEGIN',
    "  FOREACH role_name IN ARRAY ARRAY['opscore_owner','opscore_app','neondb_owner','opscore_runtime','opscore_migrator','opscore_worker'] LOOP",
    '    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = role_name) THEN',
    "      EXECUTE format('CREATE ROLE %I NOLOGIN', role_name);",
    '    END IF;',
    '  END LOOP;',
    '  ALTER ROLE neondb_owner BYPASSRLS;',
    'END',
    '$roles$;'
  ].join('\n');
  run('psql', adminArgs.concat(['-c', rolesSql]), { env: pgEnv, code: 'B2_BACKUP_RESTORE_ROLE_SETUP_FAILED' });
  run('createdb', ['--host', '127.0.0.1', '--port', port, '--username', 'postgres', 'opscore_restore'], {
    env: pgEnv,
    code: 'B2_BACKUP_RESTORE_DATABASE_CREATE_FAILED'
  });

  run('pg_restore', [
    '--no-owner', '--no-acl', '--exit-on-error',
    '--host', '127.0.0.1', '--port', port,
    '--username', 'postgres', '--dbname', 'opscore_restore',
    archive
  ], {
    env: pgEnv,
    timeout: 25 * 60 * 1000,
    code: 'B2_BACKUP_FULL_RESTORE_FAILED'
  });

  const verifySql = [
    'DO $verify$',
    'DECLARE',
    '  item record;',
    '  item_rows bigint;',
    '  total_tables integer := 0;',
    '  rls_tables integer := 0;',
    '  rls_policies bigint := 0;',
    '  total_rows bigint := 0;',
    '  migration_rows bigint := 0;',
    '  extension_list text;',
    'BEGIN',
    '  FOR item IN',
    '    SELECT schemaname, tablename',
    '      FROM pg_tables',
    "     WHERE schemaname NOT IN ('pg_catalog','information_schema')",
    "       AND schemaname NOT LIKE 'pg_toast%'",
    '  LOOP',
    '    EXECUTE format(\'SELECT count(*) FROM %I.%I\', item.schemaname, item.tablename) INTO item_rows;',
    '    total_tables := total_tables + 1;',
    '    total_rows := total_rows + item_rows;',
    '  END LOOP;',
    "  IF to_regclass('public.schema_migrations') IS NOT NULL THEN",
    "    EXECUTE 'SELECT count(*) FROM public.schema_migrations' INTO migration_rows;",
    '  END IF;',
    "  SELECT string_agg(extname, ',' ORDER BY extname) INTO extension_list",
    "    FROM pg_extension WHERE extname IN ('pgcrypto','postgis','vector');",
    "  IF total_tables < 1 OR total_rows < 1 OR migration_rows < 1 THEN",
    "    RAISE EXCEPTION 'B2_BACKUP_RESTORE_CONTENT_INCOMPLETE';",
    '  END IF;',
    "  IF NOT (extension_list LIKE '%pgcrypto%' AND extension_list LIKE '%postgis%' AND extension_list LIKE '%vector%') THEN",
    "    RAISE EXCEPTION 'B2_BACKUP_RESTORE_REQUIRED_EXTENSIONS_MISSING';",
    '  END IF;',
    "  PERFORM set_config('opscore.restore.tables', total_tables::text, false);",
    "  PERFORM set_config('opscore.restore.rows', total_rows::text, false);",
    "  PERFORM set_config('opscore.restore.migrations', migration_rows::text, false);",
    "  PERFORM set_config('opscore.restore.extensions', extension_list, false);",
    "  SELECT count(*) INTO rls_tables",
    "    FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace",
    "   WHERE c.relkind = 'r' AND c.relrowsecurity",
    "     AND n.nspname NOT IN ('pg_catalog','information_schema')",
    "     AND n.nspname NOT LIKE 'pg_toast%';",
    "  SELECT count(*) INTO rls_policies FROM pg_policies p",
    "   WHERE p.schemaname NOT IN ('pg_catalog','information_schema');",
    "  PERFORM set_config('opscore.restore.rls_tables', rls_tables::text, false);",
    "  PERFORM set_config('opscore.restore.rls_policies', rls_policies::text, false);",
    'END',
    '$verify$;',
    "SELECT current_setting('opscore.restore.tables') || '|' || current_setting('opscore.restore.rows') || '|' || current_setting('opscore.restore.migrations') || '|' || current_setting('opscore.restore.extensions') || '|' || current_setting('opscore.restore.rls_tables') || '|' || current_setting('opscore.restore.rls_policies');"
  ].join('\n');
  const summary = run('psql', [
    '--host', '127.0.0.1', '--port', port, '--username', 'postgres', '--dbname', 'opscore_restore',
    '-X', '-A', '-t', '-F', '|', '-v', 'ON_ERROR_STOP=1', '-c', verifySql
  ], { env: pgEnv, timeout: 10 * 60 * 1000, code: 'B2_BACKUP_RESTORE_CONTENT_VERIFY_FAILED' });
  const summaryLine = summary.split(/\r?\n/).map(line => line.trim()).filter(Boolean).at(-1) || '';
  const [tableText, rowText, migrationText, extensions, rlsTableText, rlsPolicyText] = summaryLine.split('|').map(value => value.trim());
  const tables = Number(tableText);
  const rows = Number(rowText);
  const migrations = Number(migrationText);
  const rlsTables = Number(rlsTableText);
  const rlsPolicies = Number(rlsPolicyText);
  if (!Number.isSafeInteger(rlsTables) || rlsTables < 0 || !Number.isSafeInteger(rlsPolicies) || rlsPolicies < 0) {
    throw new Error('B2_BACKUP_RESTORE_RLS_SUMMARY_INVALID:' + summaryLine.slice(0, 240));
  }
  if (!Number.isSafeInteger(tables) || tables < 1 || !Number.isSafeInteger(rows) || rows < 1 ||
      !Number.isSafeInteger(migrations) || migrations < 1 || !extensions) {
    throw new Error('B2_BACKUP_RESTORE_SUMMARY_INVALID:' + summaryLine.slice(0, 240));
  }
  return {
    schemaVersion: 'opscore.backup-restore-drill.v1',
    status: 'PASS',
    restoreDrill: 'PASS',
    target: 'disposable PostgreSQL 18 with PostGIS and pgvector',
    archiveBytes: stat.size,
    tables,
    rows,
    migrationLedgerRows: migrations,
    rlsEnabledTables: rlsTables,
    rlsPolicies,
    elapsedSeconds: Math.round((Date.now() - drillStartedAtMs) / 1000),
    extensions: extensions.split(','),
    productionRpoRto: 'NOT_CERTIFIED'
  };
}

let result;
try {
  result = main();
  process.stdout.write(JSON.stringify(result, null, 2) + '\n');
} catch (error) {
  const message = String(error && error.message || 'B2_BACKUP_RESTORE_FAILED');
  const code = message.split(':')[0];
  const diagnostics = (code === 'B2_BACKUP_RESTORE_CONTAINER_START_FAILED' || code === 'B2_BACKUP_RESTORE_IMAGE_BUILD_FAILED' || code === 'B2_BACKUP_RESTORE_TARGET_NOT_READY' || code === 'B2_BACKUP_RESTORE_SUMMARY_INVALID')
    ? message.slice(code.length + 1)
        .replace(/password\s*=\s*\S+/ig, 'password=[REDACTED]')
        .replace(/(POSTGRES_PASSWORD|PGPASSWORD|AWS_SECRET_ACCESS_KEY|OPSC_BACKUP_ENCRYPTION_KEY)\s*[:=]\s*\S+/ig, '$1=[REDACTED]')
        .replace(/postgres(?:ql)?:\/\/[^:\s/]+:[^@\s/]+@/ig, 'postgres://[REDACTED]@')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(-800)
    : '';
  process.stderr.write(JSON.stringify({
    schemaVersion: 'opscore.backup-restore-drill.v1',
    status: 'FAIL',
    code,
    ...(diagnostics ? { diagnostics } : {})
  }) + '\n');
  process.exitCode = 1;
} finally {
  if (containerStarted) {
    spawnSync('docker', ['rm', '--force', container], { encoding: 'utf8', timeout: 60000, windowsHide: true });
  }
  if (imageBuilt) {
    spawnSync('docker', ['image', 'rm', image], { encoding: 'utf8', timeout: 60000, windowsHide: true });
  }
  fs.rmSync(tlsDir, { recursive: true, force: true });
}
