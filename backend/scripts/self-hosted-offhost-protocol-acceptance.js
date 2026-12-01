'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');
const crypto = require('node:crypto');
const { spawn, spawnSync } = require('node:child_process');
const storage = require('./self-hosted-storage-layout');
const { ENCRYPTED_MAGIC } = require('./self-hosted-backup-bundle');

function reservePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      server.close(error => error ? reject(error) : resolve(address.port));
    });
  });
}

function waitForPort(port, child, timeoutMs = 15000) {
  const started = Date.now();
  return new Promise((resolve, reject) => {
    const attempt = () => {
      if (child.exitCode !== null) {
        reject(new Error('LOCAL_S3_SERVER_EXITED'));
        return;
      }
      const socket = net.connect({ host: '127.0.0.1', port });
      socket.once('connect', () => {
        socket.destroy();
        resolve();
      });
      socket.once('error', () => {
        socket.destroy();
        if (Date.now() - started >= timeoutMs) {
          reject(new Error('LOCAL_S3_SERVER_START_TIMEOUT'));
          return;
        }
        setTimeout(attempt, 100);
      });
    };
    attempt();
  });
}

function runWithInput(script, input, env, timeoutMs = 120000, args = []) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [script, ...args], {
      cwd: path.resolve(__dirname, '..'),
      env,
      stdio: ['pipe', 'pipe', 'pipe'],
      windowsHide: true
    });
    const stdout = [];
    let stdoutBytes = 0;
    let stderr = '';
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill('SIGTERM');
      setTimeout(() => child.kill('SIGKILL'), 5000).unref();
    }, timeoutMs);
    child.stdout.on('data', chunk => {
      stdoutBytes += chunk.length;
      if (stdoutBytes > 128 * 1024 * 1024) {
        child.kill('SIGKILL');
        reject(new Error('ACCEPTANCE_OUTPUT_LIMIT_EXCEEDED'));
        return;
      }
      stdout.push(chunk);
    });
    child.stderr.on('data', chunk => {
      stderr = (stderr + chunk.toString('utf8')).slice(-65536);
    });
    child.once('error', error => {
      clearTimeout(timer);
      reject(error);
    });
    child.once('close', (code, signal) => {
      clearTimeout(timer);
      resolve({ code, signal, timedOut, stdout: Buffer.concat(stdout), stderr });
    });
    child.stdin.end(input);
  });
}

function runPg(command, args, env, binary = false, input = undefined) {
  const result = spawnSync(command, args, {
    env,
    encoding: binary ? null : 'utf8',
    ...(input !== undefined ? { input } : {}),
    maxBuffer: 128 * 1024 * 1024,
    timeout: 60000
  });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    const stderr = binary ? result.stderr?.toString('utf8') : result.stderr;
    throw new Error('POSTGRES_ACCEPTANCE_COMMAND_FAILED:' + command + ':' + String(result.status) + ':' + String(stderr || '').slice(0, 1200));
  }
  return result.stdout;
}

function createPostgresArchive() {
  const pgEnv = {
    ...process.env,
    PGHOST: process.env.PGHOST || '127.0.0.1',
    PGPORT: process.env.PGPORT || '5432',
    PGUSER: process.env.PGUSER || 'postgres',
    PGPASSWORD: process.env.PGPASSWORD || 'opscore-offhost-test-password',
    PGCONNECT_TIMEOUT: '10'
  };
  const version = runPg('pg_dump', ['--version'], pgEnv);
  assert.match(version, /pg_dump \(PostgreSQL\) 18\./, 'paired S3 acceptance must use PostgreSQL 18 pg_dump');

  const sourceDatabase = 'opscore_offhost_source';
  const restoreDatabase = 'opscore_offhost_restored';
  runPg('createdb', ['--host', pgEnv.PGHOST, '--port', pgEnv.PGPORT, '--username', pgEnv.PGUSER, sourceDatabase], pgEnv);
  runPg('psql', [
    '--host', pgEnv.PGHOST, '--port', pgEnv.PGPORT, '--username', pgEnv.PGUSER,
    '--dbname', sourceDatabase, '--no-psqlrc', '--set', 'ON_ERROR_STOP=1',
    '--command', 'CREATE TABLE public.offhost_recovery_probe (id integer PRIMARY KEY, payload text NOT NULL, committed_at timestamptz NOT NULL DEFAULT clock_timestamp()); INSERT INTO public.offhost_recovery_probe(id,payload) VALUES (1, \'alpha\'), (2, \'beta\');'
  ], pgEnv);

  const archive = runPg('pg_dump', [
    '--host', pgEnv.PGHOST, '--port', pgEnv.PGPORT, '--username', pgEnv.PGUSER,
    '--format=custom', '--no-owner', '--no-acl', '--dbname', sourceDatabase
  ], pgEnv, true);
  assert.ok(Buffer.isBuffer(archive) && archive.length > 100, 'pg_dump must produce a non-empty custom-format archive');
  const validationDir = fs.mkdtempSync(path.join(os.tmpdir(), 'opscore-pg-dump-verify-'));
  const archiveFile = path.join(validationDir, 'source.pgdump');
  try {
    fs.chmodSync(validationDir, 0o700);
    fs.writeFileSync(archiveFile, archive, { mode: 0o600, flag: 'wx' });
    runPg('pg_restore', ['--list', archiveFile], pgEnv);
  } finally {
    fs.rmSync(validationDir, { recursive: true, force: true });
  }

  // Establish a real commit frontier included in the custom archive, then
  // commit another marker after the archive snapshot to simulate an incident.
  const snapshotFrontierEpochMs = Number(runPg('psql', [
    '--host', pgEnv.PGHOST, '--port', pgEnv.PGPORT, '--username', pgEnv.PGUSER,
    '--dbname', sourceDatabase, '--no-psqlrc', '--tuples-only', '--no-align',
    '--command', 'SELECT floor(extract(epoch from max(committed_at)) * 1000)::bigint FROM public.offhost_recovery_probe;'
  ], pgEnv).trim());
  assert.ok(Number.isSafeInteger(snapshotFrontierEpochMs) && snapshotFrontierEpochMs > 0,
    'archive must contain a committed database recovery frontier');
  // A fixed pause creates a measurable post-snapshot interval without tying
  // the assertion to CI runner clock speed or rounding whole seconds to zero.
  runPg('psql', [
    '--host', pgEnv.PGHOST, '--port', pgEnv.PGPORT, '--username', pgEnv.PGUSER,
    '--dbname', sourceDatabase, '--no-psqlrc', '--set', 'ON_ERROR_STOP=1',
    '--command', 'SELECT pg_sleep(0.25);'
  ], pgEnv);
  runPg('psql', [
    '--host', pgEnv.PGHOST, '--port', pgEnv.PGPORT, '--username', pgEnv.PGUSER,
    '--dbname', sourceDatabase, '--no-psqlrc', '--set', 'ON_ERROR_STOP=1',
    '--command', "INSERT INTO public.offhost_recovery_probe(id,payload) VALUES (3, 'after-snapshot');"
  ], pgEnv);
  const simulatedIncidentEpochMs = Number(runPg('psql', [
    '--host', pgEnv.PGHOST, '--port', pgEnv.PGPORT, '--username', pgEnv.PGUSER,
    '--dbname', sourceDatabase, '--no-psqlrc', '--tuples-only', '--no-align',
    '--command', 'SELECT floor(extract(epoch from clock_timestamp()) * 1000)::bigint;'
  ], pgEnv).trim());
  assert.ok(Number.isSafeInteger(simulatedIncidentEpochMs) && simulatedIncidentEpochMs > snapshotFrontierEpochMs,
    'simulated incident must follow the archived commit frontier');
  return { archive, pgEnv, restoreDatabase, snapshotFrontierEpochMs, simulatedIncidentEpochMs };
}

function lastJsonLine(text) {
  const lines = String(text || '').split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  for (let index = lines.length - 1; index >= 0; index -= 1) {
    try {
      const value = JSON.parse(lines[index]);
      if (value && typeof value === 'object' && !Array.isArray(value)) return value;
    } catch {}
  }
  throw new Error('ACCEPTANCE_JSON_SUMMARY_MISSING');
}

function makeFilesRoot() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'opscore-paired-offhost-files-'));
  fs.mkdirSync(path.join(root, 'org-original'), { recursive: true, mode: 0o700 });
  fs.writeFileSync(path.join(root, 'org-original', 'existing.txt'), 'original attachment payload', { mode: 0o600 });
  const layout = storage.ensureLayout(root);
  assert.equal(layout.restorePending, false);
  const active = path.join(root, '.opscore', 'active');
  fs.mkdirSync(path.join(active, 'org-new'), { recursive: true, mode: 0o700 });
  fs.writeFileSync(path.join(active, 'org-new', 'evidence.txt'), 'paired bundle evidence bytes', { mode: 0o600 });
  return root;
}

async function stopServer(server) {
  if (!server || server.exitCode !== null) return;
  server.kill('SIGTERM');
  await new Promise(resolve => {
    const timer = setTimeout(() => {
      server.kill('SIGKILL');
      resolve();
    }, 5000);
    server.once('exit', () => {
      clearTimeout(timer);
      resolve();
    });
  });
}

async function main() {
  const binary = process.env.OPSC_RCLONE_BIN || 'rclone';
  const sourceRoot = makeFilesRoot();
  const restoreRoot = makeFilesRoot();
  const key = crypto.randomBytes(32).toString('base64');
  const postgres = createPostgresArchive();
  const databaseBytes = postgres.archive;
  const port = await reservePort();
  const accessKey = 'OpsCorePairedLocalAccessKey';
  const secretKey = 'OpsCorePairedLocalSecretKey';
  const objectRoot = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'opscore-paired-s3-root-'));
  const server = spawn(binary, [
    'serve', 's3',
    '--addr', '127.0.0.1:' + String(port),
    '--auth-key', accessKey + ',' + secretKey,
    '--vfs-cache-mode', 'off',
    objectRoot
  ], {
    env: { ...process.env, RCLONE_LOG_LEVEL: 'ERROR' },
    stdio: ['ignore', 'ignore', 'pipe']
  });
  let serverError = '';
  server.stderr.on('data', chunk => {
    if (serverError.length < 12000) serverError += chunk.toString('utf8');
  });

  try {
    await waitForPort(port, server);
    const env = {
      ...process.env,
      NODE_ENV: 'test',
      OPSC_RCLONE_BIN: binary,
      OPSC_OFFHOST_TEST_ALLOW_NONLOCKED: '1',
      OPSC_OFFHOST_BACKUP_REQUIRED: 'true',
      OPSC_OFFHOST_S3_PROVIDER: 'Rclone',
      OPSC_OFFHOST_S3_ENDPOINT: 'http://127.0.0.1:' + String(port),
      OPSC_OFFHOST_S3_BUCKET: 'opscore-paired-acceptance',
      OPSC_OFFHOST_S3_ACCESS_KEY_ID: accessKey,
      OPSC_OFFHOST_S3_SECRET_ACCESS_KEY: secretKey,
      OPSC_OFFHOST_S3_PREFIX: 'paired-bundle',
      OPSC_OFFHOST_S3_RETENTION_DAYS: '7',
      OPSC_BACKUP_ENCRYPTION_KEY: key,
      OPSC_BACKUP_MAX_TOTAL_BYTES: String(1024 * 1024),
      OPSC_BACKUP_TMP_DIR: path.join(sourceRoot, '.opscore', 'backup-workspaces'),
      OPSC_FILES_VOLUME_ROOT: sourceRoot,
      OPSC_REPOSITORY_PATH: path.join(sourceRoot, '.opscore', 'active')
    };

    const wrapper = path.join(__dirname, 'self-hosted-offhost-backup.js');
    const invalidDestination = {
      ...env,
      OPSC_OFFHOST_S3_BUCKET: ''
    };
    const rejected = await runWithInput(wrapper, databaseBytes, invalidDestination);
    assert.notEqual(rejected.code, 0, 'required off-host mode must reject an incomplete destination');
    assert.equal(rejected.stdout.length, 0, 'no local bundle is published when mandatory off-host upload cannot be attempted');
    assert.match(rejected.stderr, /OFFHOST_BUCKET_REQUIRED/);

    const packed = await runWithInput(wrapper, databaseBytes, env);
    assert.equal(packed.timedOut, false, 'paired bundle pack/upload must not time out');
    assert.equal(packed.code, 0, packed.stderr || serverError || 'paired bundle upload failed');
    assert.ok(packed.stdout.length > ENCRYPTED_MAGIC.length + 12 + 16);
    assert.equal(packed.stdout.subarray(0, ENCRYPTED_MAGIC.length).equals(ENCRYPTED_MAGIC), true,
      'wrapper stdout must contain only the encrypted paired bundle');
    const summary = lastJsonLine(packed.stderr);
    assert.equal(summary.status, 'PASS');
    assert.equal(summary.schemaVersion, 'opscore.self-hosted-backup-bundle.v1');
    assert.equal(summary.fullBundleAuthenticated, true);
    assert.equal(summary.offHostBackup.status, 'PASS');
    assert.equal(summary.offHostBackup.schemaVersion, 'opscore.self-hosted-backup-bundle.v1');
    assert.equal(summary.offHostBackup.remoteReadback, 'PASS');
    assert.equal(summary.offHostBackup.qualification, 'LOCAL_S3_PROTOCOL_ONLY');
    assert.equal(summary.offHostBackup.objectLock, 'NOT_TESTED_LOCAL_PROTOCOL_ONLY');
    assert.equal(summary.offHostBackup.versioning, 'NOT_TESTED_LOCAL_PROTOCOL_ONLY');
    assert.equal(summary.offHostBackup.bytes, packed.stdout.length);
    assert.equal(summary.offHostBackup.sha256, summary.bundleSha256);
    assert.ok(summary.offHostBackup.objectKey);

    const remoteLocator = 's3://' + summary.offHostBackup.bucket + '/' + summary.offHostBackup.objectKey;
    const restoreStartedAt = process.hrtime.bigint();
    const downloadEnv = {
      ...env,
      OPSC_OFFHOST_EXPECTED_DOWNLOAD_SHA256: summary.bundleSha256
    };
    const downloaded = await runWithInput(wrapper, Buffer.alloc(0), downloadEnv, 120000, ['download', remoteLocator]);
    assert.equal(downloaded.timedOut, false, 'remote restore download must not time out');
    assert.equal(downloaded.code, 0, downloaded.stderr || serverError || 'remote paired bundle download failed');
    assert.deepEqual(downloaded.stdout, packed.stdout, 'downloaded ciphertext must match the published bundle bytes');
    const downloadSummary = lastJsonLine(downloaded.stderr);
    assert.equal(downloadSummary.status, 'PASS');
    assert.equal(downloadSummary.operation, 'DOWNLOAD');
    assert.equal(downloadSummary.offHostBackup.schemaVersion, 'opscore.self-hosted-backup-bundle.v1');
    assert.equal(downloadSummary.offHostBackup.remoteReadback, 'PASS');
    assert.equal(downloadSummary.offHostBackup.sha256, summary.bundleSha256);

    const unpackEnv = {
      ...env,
      OPSC_FILES_VOLUME_ROOT: restoreRoot,
      OPSC_REPOSITORY_PATH: path.join(restoreRoot, '.opscore', 'active'),
      OPSC_BACKUP_TMP_DIR: path.join(restoreRoot, '.opscore', 'restore-workspaces'),
      OPSC_RESTORE_DATABASE_NAME: 'opscore_acceptance',
      OPSC_RESTORE_STAGING_DATABASE_NAME: 'opscore_acceptance_stage',
      OPSC_RESTORE_PREVIOUS_DATABASE_NAME: 'opscore_acceptance_before',
      OPSC_RESTORE_PREVIOUS_APP_RUNNING: '0',
      OPSC_RESTORE_PREVIOUS_WEBHOOK_WORKER_RUNNING: '0'
    };
    const bundleScript = path.join(__dirname, 'self-hosted-backup-bundle.js');
    const unpacked = spawnSync(process.execPath, [bundleScript, 'unpack'], {
      cwd: path.resolve(__dirname, '..'),
      input: downloaded.stdout,
      env: unpackEnv,
      encoding: null,
      maxBuffer: 8 * 1024 * 1024,
      timeout: 30000
    });
    assert.equal(unpacked.status, 0, unpacked.stderr?.toString() || 'paired bundle restore validation failed');
    assert.deepEqual(unpacked.stdout, databaseBytes, 'restored database stream must match original pg_dump archive bytes');
    assert.match(unpacked.stderr.toString(), /"phase":"PREPARED"/);

    const restoredDump = path.join(restoreRoot, 'database-restored.pgdump');
    await fs.promises.writeFile(restoredDump, unpacked.stdout, { mode: 0o600, flag: 'wx' });
    const restoreDatabase = postgres.restoreDatabase;
    runPg('createdb', [
      '--host', postgres.pgEnv.PGHOST, '--port', postgres.pgEnv.PGPORT,
      '--username', postgres.pgEnv.PGUSER, restoreDatabase
    ], postgres.pgEnv);
    runPg('pg_restore', [
      '--host', postgres.pgEnv.PGHOST, '--port', postgres.pgEnv.PGPORT,
      '--username', postgres.pgEnv.PGUSER, '--dbname', restoreDatabase,
      '--no-owner', '--no-acl', '--exit-on-error', restoredDump
    ], postgres.pgEnv);
    const restoredProbe = runPg('psql', [
      '--host', postgres.pgEnv.PGHOST, '--port', postgres.pgEnv.PGPORT,
      '--username', postgres.pgEnv.PGUSER, '--dbname', restoreDatabase,
      '--no-psqlrc', '--tuples-only', '--no-align',
      '--command', "SELECT string_agg(id::text || ':' || payload, ',' ORDER BY id) || '|' || floor(extract(epoch from max(committed_at)) * 1000)::bigint::text || '|' || count(*) FILTER (WHERE payload='after-snapshot')::text FROM public.offhost_recovery_probe;"
    ], postgres.pgEnv).trim();
    const [restoredRows, restoredFrontierRaw, postSnapshotRowsRaw] = restoredProbe.split('|');
    assert.equal(restoredRows, '1:alpha,2:beta', 'pg_restore must recover the source PostgreSQL rows');
    assert.equal(Number(restoredFrontierRaw), postgres.snapshotFrontierEpochMs,
      'restore must preserve the last committed timestamp included in the archive');
    assert.equal(Number(postSnapshotRowsRaw), 0,
      'post-snapshot commit must not appear in the simulated point-in-time recovery');
    const simulatedRpoMilliseconds = postgres.simulatedIncidentEpochMs - postgres.snapshotFrontierEpochMs;
    assert.ok(Number.isSafeInteger(simulatedRpoMilliseconds) && simulatedRpoMilliseconds >= 250,
      'simulated RPO interval must include the controlled post-snapshot delay');

    const switched = storage.switchPreparedRestore(restoreRoot);
    assert.equal(switched.activeGeneration.startsWith('generations/restore-'), true);
    storage.assertReady(restoreRoot);
    const active = path.join(restoreRoot, '.opscore', 'active');
    assert.equal(fs.readFileSync(path.join(active, 'org-original', 'existing.txt'), 'utf8'), 'original attachment payload');
    assert.equal(fs.readFileSync(path.join(active, 'org-new', 'evidence.txt'), 'utf8'), 'paired bundle evidence bytes');
    const finalized = storage.finalizeRestore(restoreRoot);
    assert.equal(finalized.status, 'FINALIZED');
    assert.equal(storage.readJournal(restoreRoot), null);
    const simulatedRtoMilliseconds = Number((process.hrtime.bigint() - restoreStartedAt) / 1000000n);
    assert.ok(Number.isSafeInteger(simulatedRtoMilliseconds) && simulatedRtoMilliseconds > 0,
      'simulated restore RTO must be a positive monotonic duration');

    process.stdout.write(JSON.stringify({
      status: 'PASS',
      qualification: 'LOCAL_S3_PROTOCOL_ONLY',
      schemaVersion: summary.schemaVersion,
      encryptedBundleBytes: packed.stdout.length,
      encryptedBundleSha256: summary.bundleSha256,
      uploadedSchemaVersion: summary.offHostBackup.schemaVersion,
      remoteReadback: summary.offHostBackup.remoteReadback,
      remoteDownload: downloadSummary.offHostBackup.remoteReadback,
      restoredDatabaseBytes: unpacked.stdout.length,
      restoredDatabaseProbe: restoredRows,
      simulatedRpoMilliseconds,
      rpoEvidenceClass: 'DISPOSABLE_POSTGRESQL_18_LOOPBACK_SIMULATION',
      productionRpoCertification: false,
      simulatedRtoMilliseconds,
      rtoEvidenceScope: 'LOOPBACK_REMOTE_DOWNLOAD_DECRYPTION_POSTGRES_RESTORE_ATTACHMENT_SWITCH_FINALIZE; APPLICATION_HEALTH_GATE_NOT_INCLUDED',
      productionRtoCertification: false,
      restoredAttachmentEntries: 2,
      objectLock: 'NOT_TESTED',
      bucketVersioning: 'NOT_TESTED',
      externalProviderAcceptance: false
    }, null, 2) + '\n');
  } finally {
    await stopServer(server);
    await fs.promises.rm(sourceRoot, { recursive: true, force: true });
    await fs.promises.rm(restoreRoot, { recursive: true, force: true });
    await fs.promises.rm(objectRoot, { recursive: true, force: true });
  }
}

main().catch(error => {
  const detail = String(error && error.message || 'SELF_HOSTED_PAIRED_OFFHOST_ACCEPTANCE_FAILED')
    .split('OpsCorePairedLocalAccessKey').join('[REDACTED]')
    .split('OpsCorePairedLocalSecretKey').join('[REDACTED]')
    .slice(0, 1600);
  process.stderr.write(JSON.stringify({
    status: 'FAIL',
    code: String(detail).split(':')[0],
    detail
  }) + '\n');
  process.exitCode = 1;
});
