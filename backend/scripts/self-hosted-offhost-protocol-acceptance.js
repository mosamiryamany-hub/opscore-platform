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
  const databaseBytes = Buffer.from('controlled PostgreSQL custom-format archive bytes for paired bundle test');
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
    assert.deepEqual(unpacked.stdout, databaseBytes, 'restored database stream must match original bytes');
    assert.match(unpacked.stderr.toString(), /"phase":"PREPARED"/);

    const switched = storage.switchPreparedRestore(restoreRoot);
    assert.equal(switched.activeGeneration.startsWith('generations/restore-'), true);
    storage.assertReady(restoreRoot);
    const active = path.join(restoreRoot, '.opscore', 'active');
    assert.equal(fs.readFileSync(path.join(active, 'org-original', 'existing.txt'), 'utf8'), 'original attachment payload');
    assert.equal(fs.readFileSync(path.join(active, 'org-new', 'evidence.txt'), 'utf8'), 'paired bundle evidence bytes');
    const finalized = storage.finalizeRestore(restoreRoot);
    assert.equal(finalized.status, 'FINALIZED');
    assert.equal(storage.readJournal(restoreRoot), null);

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
