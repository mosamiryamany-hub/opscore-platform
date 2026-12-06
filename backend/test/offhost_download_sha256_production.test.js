'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');

const { downloadEncryptedBackup } = require('../scripts/offhost-backup-s3');

function productionEnv(overrides = {}) {
  return {
    NODE_ENV: 'production',
    OPSC_OFFHOST_S3_PROVIDER: 'Other',
    OPSC_OFFHOST_S3_ENDPOINT: 'https://objects.example.invalid',
    OPSC_OFFHOST_S3_BUCKET: 'opscore-production-backups',
    OPSC_OFFHOST_S3_ACCESS_KEY_ID: 'unit-test-access-key',
    OPSC_OFFHOST_S3_SECRET_ACCESS_KEY: 'unit-test-secret-key-value',
    OPSC_OFFHOST_S3_PREFIX: 'tenant-backups',
    OPSC_OFFHOST_S3_REGION: 'auto',
    OPSC_OFFHOST_S3_RETENTION_DAYS: '30',
    OPSC_OFFHOST_S3_OBJECT_LOCK_MODE: 'GOVERNANCE',
    ...overrides
  };
}

const FUTURE_ISO = new Date(Date.now() + 30 * 86400000).toISOString();
const LOCATOR = 's3://opscore-production-backups/tenant-backups/2026/12/opscore-20261206.bundle.aesgcm';

function makeRunCommand(handlers) {
  return async (_binary, args) => {
    if (args[args.length - 1] === 'version') return { code: 0, stdout: 'rclone v1.76.0\n', stderr: '' };
    if (args.includes('versioning')) return { code: 0, stdout: 'Versioning enabled for bucket opscore-production-backups\n', stderr: '' };
    if (args.includes('lsjson')) return { code: 0, stdout: JSON.stringify(handlers.stat()), stderr: '' };
    if (args.includes('copyto')) {
      const outIdx = args.indexOf('copyto');
      const outFile = args[outIdx + 2];
      await handlers.copyto(outFile);
      return { code: 0, stdout: '', stderr: '' };
    }
    if (args.includes('check')) { await handlers.check(); return { code: 0, stdout: '', stderr: '' }; }
    throw new Error('UNEXPECTED_RCLONE_COMMAND');
  };
}

function lockMeta(extra) {
  return Object.assign({
    'object-lock-mode': 'GOVERNANCE',
    'object-lock-retain-until-date': FUTURE_ISO
  }, extra || {});
}

async function runProductionDownload({ bytes, stat, expectedSha256, copyto, check, envOverrides }) {
  const workspace = fs.mkdtempSync(path.join(os.tmpdir(), 'opscore-dl-prod-'));
  const remoteArtifact = path.join(workspace, 'remote.bundle.aesgcm');
  const outputArtifact = path.join(workspace, 'downloaded.bundle.aesgcm');
  if (bytes) fs.writeFileSync(remoteArtifact, bytes, { mode: 0o600 });
  try {
    return await downloadEncryptedBackup(LOCATOR, {
      outputFile: outputArtifact,
      schemaVersion: 'opscore.self-hosted-backup-bundle.v1',
      expectedSha256,
      env: productionEnv(envOverrides),
      runCommand: makeRunCommand({
        stat: stat || (() => ({ Size: bytes.length, Metadata: lockMeta() })),
        copyto: copyto || ((outFile) => fs.promises.copyFile(remoteArtifact, outFile)),
        check: check || (() => {})
      })
    });
  } finally {
    fs.rmSync(workspace, { recursive: true, force: true });
  }
}

test('production download succeeds when B2 omits opscore-sha256 metadata but computed digest matches expected', async () => {
  const bytes = Buffer.from('production paired bundle fixture without metadata roundtrip');
  const digest = crypto.createHash('sha256').update(bytes).digest('hex');
  const result = await runProductionDownload({
    bytes, expectedSha256: digest,
    stat: () => ({ Size: bytes.length, Metadata: lockMeta() })
  });
  assert.equal(result.status, 'PASS');
  assert.equal(result.sha256, digest);
  assert.equal(result.qualification, 'EXTERNAL_PROVIDER');
  assert.equal(result.versioning, 'ENABLED');
  assert.equal(result.objectLock, 'GOVERNANCE');
});

test('production download succeeds when opscore-sha256 metadata present and matches expected', async () => {
  const bytes = Buffer.from('production paired bundle fixture with matching metadata');
  const digest = crypto.createHash('sha256').update(bytes).digest('hex');
  const result = await runProductionDownload({
    bytes, expectedSha256: digest,
    stat: () => ({ Size: bytes.length, Metadata: lockMeta({
      'opscore-sha256': digest,
      'opscore-backup-schema': 'opscore.self-hosted-backup-bundle.v1'
    }) })
  });
  assert.equal(result.status, 'PASS');
  assert.equal(result.sha256, digest);
});

test('production download fails closed when opscore-sha256 metadata differs from expected', async () => {
  const bytes = Buffer.from('production paired bundle fixture with conflicting metadata');
  const digest = crypto.createHash('sha256').update(bytes).digest('hex');
  const other = crypto.createHash('sha256').update(Buffer.from('different')).digest('hex');
  await assert.rejects(
    () => runProductionDownload({
      bytes, expectedSha256: digest,
      stat: () => ({ Size: bytes.length, Metadata: lockMeta({ 'opscore-sha256': other }) })
    }),
    /OFFHOST_REMOTE_SHA256_METADATA_MISMATCH/
  );
});

test('production download fails when downloaded bytes differ from expected digest', async () => {
  const bytes = Buffer.from('production paired bundle fixture for digest mismatch');
  const digest = crypto.createHash('sha256').update(bytes).digest('hex');
  const tampered = Buffer.concat([bytes.slice(0, bytes.length - 1), Buffer.from('Z')]);
  await assert.rejects(
    () => runProductionDownload({
      bytes, expectedSha256: digest,
      stat: () => ({ Size: bytes.length, Metadata: lockMeta() }),
      copyto: (outFile) => fs.writeFileSync(outFile, tampered, { mode: 0o600 })
    }),
    /OFFHOST_DOWNLOAD_SHA256_MISMATCH/
  );
});

test('production download fails when downloaded size differs from remote stat size', async () => {
  const bytes = Buffer.from('production paired bundle fixture for size mismatch');
  const digest = crypto.createHash('sha256').update(bytes).digest('hex');
  await assert.rejects(
    () => runProductionDownload({
      bytes, expectedSha256: digest,
      stat: () => ({ Size: bytes.length, Metadata: lockMeta() }),
      copyto: (outFile) => fs.writeFileSync(outFile, Buffer.from('short'), { mode: 0o600 })
    }),
    /OFFHOST_DOWNLOAD_SIZE_MISMATCH/
  );
});

test('production download fails when output artifact changes during post-download verification', async () => {
  const workspace = fs.mkdtempSync(path.join(os.tmpdir(), 'opscore-dl-mut-'));
  const remoteArtifact = path.join(workspace, 'remote.bundle.aesgcm');
  const outputArtifact = path.join(workspace, 'downloaded.bundle.aesgcm');
  const bytes = Buffer.from('production paired bundle fixture for post-download mutation');
  fs.writeFileSync(remoteArtifact, bytes, { mode: 0o600 });
  const digest = crypto.createHash('sha256').update(bytes).digest('hex');
  try {
    await assert.rejects(
      () => downloadEncryptedBackup(LOCATOR, {
        outputFile: outputArtifact,
        schemaVersion: 'opscore.self-hosted-backup-bundle.v1',
        expectedSha256: digest,
        env: productionEnv(),
        runCommand: makeRunCommand({
          stat: () => ({ Size: bytes.length, Metadata: lockMeta() }),
          copyto: (outFile) => fs.promises.copyFile(remoteArtifact, outFile),
          check: async () => {
            fs.writeFileSync(outputArtifact, Buffer.concat([bytes, Buffer.from('EXTRA')]), { mode: 0o600 });
          }
        })
      }),
      /OFFHOST_DOWNLOAD_ARTIFACT_CHANGED/
    );
  } finally {
    fs.rmSync(workspace, { recursive: true, force: true });
  }
});

test('production download fails when expected download sha256 is missing', async () => {
  const bytes = Buffer.from('production paired bundle fixture missing expected digest');
  await assert.rejects(
    () => runProductionDownload({ bytes, expectedSha256: undefined, stat: () => ({ Size: bytes.length, Metadata: lockMeta() }) }),
    /OFFHOST_EXPECTED_DOWNLOAD_SHA256_REQUIRED/
  );
});

test('production download fails when expected download sha256 is not valid 64-char hex', async () => {
  const bytes = Buffer.from('production paired bundle fixture invalid expected digest');
  await assert.rejects(
    () => runProductionDownload({ bytes, expectedSha256: 'not-a-real-sha256', stat: () => ({ Size: bytes.length, Metadata: lockMeta() }) }),
    /OFFHOST_EXPECTED_DOWNLOAD_SHA256_REQUIRED/
  );
});
