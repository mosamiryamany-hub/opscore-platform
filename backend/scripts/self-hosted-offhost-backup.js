'use strict';

const { assertScratchQualified } = require('./backup-scratch-qualification');

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { pipeline } = require('node:stream/promises');
const { uploadEncryptedBackup, downloadEncryptedBackup } = require('./offhost-backup-s3');

const BUNDLE_SCRIPT = path.join(__dirname, 'self-hosted-backup-bundle.js');
const BUNDLE_SCHEMA = 'opscore.self-hosted-backup-bundle.v1';
const OFFHOST_CONFIG_KEYS = [
  'OPSC_OFFHOST_S3_BUCKET',
  'OPSC_OFFHOST_S3_PROVIDER',
  'OPSC_OFFHOST_S3_ENDPOINT',
  'OPSC_OFFHOST_S3_REGION',
  'OPSC_OFFHOST_S3_ACCESS_KEY_ID',
  'OPSC_OFFHOST_S3_SECRET_ACCESS_KEY',
  'OPSC_OFFHOST_S3_SESSION_TOKEN',
  'OPSC_OFFHOST_S3_PREFIX',
  'OPSC_OFFHOST_S3_RETENTION_DAYS',
  'OPSC_OFFHOST_S3_OBJECT_LOCK_MODE',
  'OPSC_OFFHOST_S3_COMPLIANCE_CONFIRM',
  'OPSC_OFFHOST_S3_COMMAND_TIMEOUT_MS',
  'OPSC_OFFHOST_S3_USE_ENV_AUTH',
  'OPSC_OFFHOST_S3_SET_OBJECT_LOCK_AFTER_UPLOAD',
  'OPSC_OFFHOST_S3_FORCE_PATH_STYLE'
];

function fail(code) {
  throw new Error(code);
}

function parseBackupRequired(value) {
  const normalized = String(value ?? '').trim().toLowerCase();
  if (!normalized) return false;
  if (['1', 'true', 'yes'].includes(normalized)) return true;
  if (['0', 'false', 'no'].includes(normalized)) return false;
  fail('OFFHOST_BACKUP_REQUIRED_INVALID');
}

function hasOffhostConfiguration(env = process.env) {
  return OFFHOST_CONFIG_KEYS.some(name => {
    const raw = String(env[name] ?? '').trim();
    if (!raw) return false;
    // Explicit false values are defaults, not evidence that a destination was
    // configured. In particular the shipped env template sets USE_ENV_AUTH=false.
    if (['false', '0', 'no'].includes(raw.toLowerCase())) return false;
    return true;
  });
}

function shouldUploadOffhost(env = process.env) {
  return parseBackupRequired(env.OPSC_OFFHOST_BACKUP_REQUIRED) || hasOffhostConfiguration(env);
}

async function syncCompletedArtifact(filePath) {
  const handle = await fs.promises.open(filePath, 'r+');
  try { await handle.sync(); } finally { await handle.close(); }
  const directory = await fs.promises.open(path.dirname(filePath), 'r');
  try { await directory.sync(); } finally { await directory.close(); }
}

function buildBundlePackEnvironment(env = process.env) {
  // The bundle builder only needs the encryption key and attachment/storage
  // paths. Never forward S3/AWS credentials or unrelated service secrets to
  // this child process; only the outer wrapper performs remote transport.
  const allowed = [
    'OPSC_BACKUP_ENCRYPTION_KEY',
    'OPSC_BACKUP_MAX_TOTAL_BYTES',
    'OPSC_BACKUP_TMP_DIR',
    'OPSC_FILES_VOLUME_ROOT',
    'OPSC_REPOSITORY_PATH'
  ];
  const result = {};
  for (const name of ['PATH', 'HOME', 'TMPDIR', 'TEMP', 'TMP', 'NODE_ENV', 'TZ', ...allowed]) {
    if (env[name] !== undefined) result[name] = String(env[name]);
  }
  return result;
}

function parsePackSummary(stderr) {
  const lines = String(stderr || '').split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  for (let index = lines.length - 1; index >= 0; index -= 1) {
    try {
      const value = JSON.parse(lines[index]);
      if (value && value.status === 'PASS' &&
          value.schemaVersion === BUNDLE_SCHEMA &&
          value.encryption === 'AES-256-GCM' &&
          value.fullBundleAuthenticated === true &&
          Number.isSafeInteger(value.bundleBytes) && value.bundleBytes > 0 &&
          /^[a-f0-9]{64}$/.test(value.bundleSha256 || '')) {
        return value;
      }
    } catch {}
  }
  fail('OFFHOST_PAIRED_BUNDLE_PACK_ATTESTATION_MISSING');
}

function runBundlePack(outputFile, env = process.env, input = process.stdin) {
  return new Promise(async (resolve, reject) => {
    let child;
    let childExit;
    let settled = false;
    let stderr = '';
    const finishError = async error => {
      if (settled) return;
      settled = true;
      if (child && child.exitCode === null) child.kill('SIGTERM');
      // Do not unlink the partial artifact while the packer may still hold it
      // open and writing. Wait for its stdio/child close before cleanup.
      if (childExit) await childExit.catch(() => {});
      await fs.promises.rm(outputFile, { force: true }).catch(() => {});
      reject(error);
    };

    try {
      child = spawn(process.execPath, [BUNDLE_SCRIPT, 'pack', '-', '-'], {
        env: buildBundlePackEnvironment(env),
        stdio: ['pipe', 'pipe', 'pipe'],
        windowsHide: true
      });
    } catch {
      await finishError(new Error('OFFHOST_PAIRED_BUNDLE_PACK_START_FAILED'));
      return;
    }

    child.stderr.on('data', chunk => {
      stderr = (stderr + chunk.toString('utf8')).slice(-65536);
    });

    childExit = new Promise((resolveExit, rejectExit) => {
      child.once('error', () => rejectExit(new Error('OFFHOST_PAIRED_BUNDLE_PACK_START_FAILED')));
      child.once('close', (code, signal) => resolveExit({ code, signal }));
    });

    const output = fs.createWriteStream(outputFile, { flags: 'wx', mode: 0o600 });
    try {
      const [exit] = await Promise.all([
        childExit,
        pipeline(input, child.stdin),
        pipeline(child.stdout, output)
      ]);
      if (exit.code !== 0) {
        const lastLine = stderr.split(/\r?\n/).map(line => line.trim()).filter(Boolean).at(-1) || '';
        let errorCode = 'OFFHOST_PAIRED_BUNDLE_PACK_FAILED';
        if (/^[A-Z0-9_:-]{3,160}$/.test(lastLine)) errorCode = lastLine.split(':')[0];
        throw new Error(errorCode);
      }
      const summary = parsePackSummary(stderr);
      const stat = await fs.promises.lstat(outputFile);
      if (!stat.isFile() || stat.isSymbolicLink() || stat.nlink > 1 ||
          stat.size !== summary.bundleBytes || stat.size <= 0) {
        fail('OFFHOST_PAIRED_BUNDLE_ARTIFACT_MISMATCH');
      }
      await fs.promises.chmod(outputFile, 0o600);
      await syncCompletedArtifact(outputFile);
      settled = true;
      resolve({ summary, stderr });
    } catch (error) {
      await finishError(error);
    }
  });
}

function resolveArtifactName(value) {
  const name = String(value || 'opscore-paired-backup.bundle.aesgcm');
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,254}$/.test(name) || name.startsWith('.')) {
    fail('OFFHOST_PAIRED_ARTIFACT_NAME_INVALID');
  }
  return name;
}

async function main() {
  try {
  assertScratchQualified(process.env.OPSC_BACKUP_TMP_DIR);
} catch (error) {
  process.stderr.write(JSON.stringify({
    status: 'FAIL',
    code: error.code || 'BACKUP_SCRATCH_QUALIFICATION_FAILED',
    detail: error.message
  }) + '\n');
  process.exit(1);
}
const command = process.argv[2] || 'pack';
  if (!['pack', 'download'].includes(command)) fail('OFFHOST_PAIRED_BUNDLE_COMMAND_INVALID');

  const workspace = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'opscore-paired-offhost-'));
  try {
    await fs.promises.chmod(workspace, 0o700);
    if (command === 'download') {
      const locator = process.argv[3] || '';
      if (!locator) fail('OFFHOST_REMOTE_OBJECT_LOCATOR_REQUIRED');
      const bundleFile = path.join(workspace, 'remote-paired-backup.bundle.aesgcm');
      const remoteResult = await downloadEncryptedBackup(locator, {
        outputFile: bundleFile,
        schemaVersion: BUNDLE_SCHEMA,
        expectedSha256: process.env.OPSC_OFFHOST_EXPECTED_DOWNLOAD_SHA256
      });
      await pipeline(fs.createReadStream(bundleFile), process.stdout);
      process.stderr.write(JSON.stringify({
        status: 'PASS',
        operation: 'DOWNLOAD',
        schemaVersion: remoteResult.schemaVersion,
        encryption: remoteResult.encryption,
        bundleBytes: remoteResult.bytes,
        bundleSha256: remoteResult.sha256,
        offHostBackup: remoteResult
      }) + '\n');
      return;
    }

    const bundleFile = path.join(workspace, resolveArtifactName(process.env.OPSC_OFFHOST_ARTIFACT_NAME));
    const { summary, stderr } = await runBundlePack(bundleFile, process.env, process.stdin);
    const offHostBackup = shouldUploadOffhost(process.env)
      ? await uploadEncryptedBackup(bundleFile, { schemaVersion: BUNDLE_SCHEMA })
      : {
          status: 'NOT_CONFIGURED',
          qualification: 'LOCAL_PAIRED_BUNDLE_ONLY',
          schemaVersion: BUNDLE_SCHEMA
        };

    // The bundle is published to the caller only after the optional remote copy
    // has completed its metadata/retention checks and full byte-for-byte readback.
    await pipeline(fs.createReadStream(bundleFile), process.stdout);
    if (stderr) process.stderr.write(stderr);
    process.stderr.write(JSON.stringify({
      status: 'PASS',
      schemaVersion: BUNDLE_SCHEMA,
      encryption: 'AES-256-GCM',
      fullBundleAuthenticated: true,
      bundleBytes: summary.bundleBytes,
      bundleSha256: summary.bundleSha256,
      databaseBytes: summary.databaseBytes,
      fileEntries: summary.files,
      attachmentBytes: summary.fileBytes,
      totalPayloadBytes: summary.totalPayloadBytes,
      offHostBackup
    }) + '\n');
  } finally {
    await fs.promises.rm(workspace, { recursive: true, force: true });
  }
}
if (require.main === module) {
  main().catch(error => {
    let detail = String(error && error.message || 'OFFHOST_PAIRED_BACKUP_FAILED').slice(0, 1400);
    for (const name of [
      'OPSC_OFFHOST_S3_ACCESS_KEY_ID',
      'OPSC_OFFHOST_S3_SECRET_ACCESS_KEY',
      'OPSC_OFFHOST_S3_SESSION_TOKEN',
      'AWS_ACCESS_KEY_ID',
      'AWS_SECRET_ACCESS_KEY',
      'AWS_SESSION_TOKEN',
      'AWS_CONTAINER_AUTHORIZATION_TOKEN'
    ]) {
      const secret = String(process.env[name] || '');
      if (secret) detail = detail.split(secret).join('[REDACTED]');
    }
    process.stderr.write(JSON.stringify({
      status: 'FAIL',
      code: detail.split(':')[0],
      detail
    }) + '\n');
    process.exitCode = 1;
  });
}

module.exports = {
  BUNDLE_SCHEMA,
  OFFHOST_CONFIG_KEYS,
  buildBundlePackEnvironment,
  resolveArtifactName,
  syncCompletedArtifact,
  hasOffhostConfiguration,
  main,
  parseBackupRequired,
  parsePackSummary,
  shouldUploadOffhost,
  runBundlePack
};
