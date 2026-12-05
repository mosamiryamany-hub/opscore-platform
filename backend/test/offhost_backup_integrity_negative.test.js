'use strict';

// Negative/positive integrity proofs for the unified off-host backup stack.
// Scope: GCM tamper/truncation/wrong-key rejection, interrupted upload
// leaving the artifact untouched, no PASS before remote metadata readback,
// expired Object Lock rejection, and credential redaction in failures.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { encryptFile, decryptFile } = require('../scripts/backup-postgres-encrypted');
const { uploadEncryptedBackup, verifyObjectLockNotExpired } = require('../scripts/offhost-backup-s3');

function tmpdir() { return fs.mkdtempSync(path.join(os.tmpdir(), 'opscore-integrity-')); }

test('GCM tag tamper is rejected and no plaintext output is written', async () => {
  const dir = tmpdir();
  try {
    const plain = path.join(dir, 'plain.bin');
    const cipher = path.join(dir, 'cipher.aesgcm');
    const restored = path.join(dir, 'restored.bin');
    const key = crypto.randomBytes(32);
    fs.writeFileSync(plain, crypto.randomBytes(4096));
    await encryptFile(plain, cipher, key);
    const bytes = fs.readFileSync(cipher);
    bytes[bytes.length - 20] ^= 0x01; // flip a bit inside the ciphertext body
    fs.writeFileSync(cipher, bytes, { flag: 'w', mode: 0o600 });
    await assert.rejects(() => decryptFile(cipher, restored, key));
    assert.equal(fs.existsSync(restored), false, 'no plaintext may survive a failed authentication');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('truncated ciphertext fails closed with BACKUP_CIPHERTEXT_TRUNCATED', async () => {
  const dir = tmpdir();
  try {
    const plain = path.join(dir, 'plain.bin');
    const cipher = path.join(dir, 'cipher.aesgcm');
    const restored = path.join(dir, 'restored.bin');
    const key = crypto.randomBytes(32);
    fs.writeFileSync(plain, crypto.randomBytes(2048));
    await encryptFile(plain, cipher, key);
    const bytes = fs.readFileSync(cipher);
    fs.writeFileSync(cipher, bytes.subarray(0, 24), { flag: 'w', mode: 0o600 });
    await assert.rejects(() => decryptFile(cipher, restored, key), /BACKUP_CIPHERTEXT_TRUNCATED/);
    assert.equal(fs.existsSync(restored), false);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('wrong decryption key is rejected by GCM authentication', async () => {
  const dir = tmpdir();
  try {
    const plain = path.join(dir, 'plain.bin');
    const cipher = path.join(dir, 'cipher.aesgcm');
    const restored = path.join(dir, 'restored.bin');
    fs.writeFileSync(plain, crypto.randomBytes(1024));
    await encryptFile(plain, cipher, crypto.randomBytes(32));
    await assert.rejects(() => decryptFile(cipher, restored, crypto.randomBytes(32)));
    assert.equal(fs.existsSync(restored), false);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('interrupted upload rejects, never reports PASS, and leaves the artifact byte-identical', async () => {
  const dir = tmpdir();
  try {
    const artifact = path.join(dir, 'opscore-20261201T000000000000.bundle.aesgcm');
    const bytes = crypto.randomBytes(512);
    fs.writeFileSync(artifact, bytes, { mode: 0o600 });
    const before = crypto.createHash('sha256').update(bytes).digest('hex');
    const env = {
      NODE_ENV: 'test',
      OPSC_OFFHOST_TEST_ALLOW_NONLOCKED: '1',
      OPSC_OFFHOST_S3_PROVIDER: 'Rclone',
      OPSC_OFFHOST_S3_ENDPOINT: 'http://127.0.0.1:8080',
      OPSC_OFFHOST_S3_BUCKET: 'opscore-test-bucket',
      OPSC_OFFHOST_S3_ACCESS_KEY_ID: 'unit-interrupt-access-key',
      OPSC_OFFHOST_S3_SECRET_ACCESS_KEY: 'unit-interrupt-secret-key-value',
      OPSC_OFFHOST_S3_PREFIX: 'acceptance',
      OPSC_OFFHOST_S3_RETENTION_DAYS: '7'
    };
    let sawPass = false;
    await assert.rejects(
      () => uploadEncryptedBackup(artifact, {
        schemaVersion: 'opscore.self-hosted-backup-bundle.v1',
        env,
        runCommand: async (binary, args) => {
          if (args[args.length - 1] === 'version') return { code: 0, stdout: 'rclone v1.76.0\n', stderr: '' };
          if (args.includes('mkdir')) return { code: 0, stdout: '', stderr: '' };
          if (args.includes('copyto')) {
            // The module delegates exit-code handling to the injected runner,
            // mirroring runProcess: a non-zero upload exit must surface as
            // OFFHOST_RCLONE_COMMAND_FAILED and abort before any readback.
            throw new Error('OFFHOST_RCLONE_COMMAND_FAILED:1:args=copyto:stderr=connection reset by peer during copyto');
          }
          sawPass = true;
          throw new Error('UNEXPECTED_COMMAND_AFTER_FAILED_UPLOAD');
        }
      }),
      /OFFHOST_RCLONE_COMMAND_FAILED/
    );
    assert.equal(sawPass, false, 'no PASS result may be produced after a failed upload');
    const after = crypto.createHash('sha256').update(fs.readFileSync(artifact)).digest('hex');
    assert.equal(after, before, 'failed upload must not modify the local artifact');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('upload refuses PASS when remote metadata digest readback mismatches', async () => {
  const dir = tmpdir();
  try {
    const artifact = path.join(dir, 'opscore-20261201T000000000000.bundle.aesgcm');
    fs.writeFileSync(artifact, crypto.randomBytes(256), { mode: 0o600 });
    const env = {
      NODE_ENV: 'production',
      OPSC_OFFHOST_S3_PROVIDER: 'Other',
      OPSC_OFFHOST_S3_ENDPOINT: 'https://objects.example.invalid',
      OPSC_OFFHOST_S3_BUCKET: 'opscore-production-backups',
      OPSC_OFFHOST_S3_ACCESS_KEY_ID: 'unit-meta-access-key',
      OPSC_OFFHOST_S3_SECRET_ACCESS_KEY: 'unit-meta-secret-key-value',
      OPSC_OFFHOST_S3_PREFIX: 'tenant-backups',
      OPSC_OFFHOST_S3_REGION: 'auto',
      OPSC_OFFHOST_S3_RETENTION_DAYS: '30',
      OPSC_OFFHOST_S3_OBJECT_LOCK_MODE: 'GOVERNANCE'
    };
    await assert.rejects(
      () => uploadEncryptedBackup(artifact, {
        schemaVersion: 'opscore.self-hosted-backup-bundle.v1',
        env,
        runCommand: async (binary, args) => {
          if (args[args.length - 1] === 'version') return { code: 0, stdout: 'rclone v1.76.0\n', stderr: '' };
          if (args.includes('versioning')) return { code: 0, stdout: 'Enabled\n', stderr: '' };
          if (args.includes('copyto')) return { code: 0, stdout: '', stderr: '' };
          if (args.includes('lsjson')) {
            return {
              code: 0,
              stdout: JSON.stringify({
                Size: 256,
                Metadata: {
                  'opscore-sha256': '0'.repeat(64),
                  'opscore-backup-schema': 'opscore.self-hosted-backup-bundle.v1',
                  'object-lock-mode': 'GOVERNANCE',
                  'object-lock-retain-until-date': new Date(Date.now() + 86400000).toISOString()
                }
              }),
              stderr: ''
            };
          }
          throw new Error('UNEXPECTED_COMMAND');
        }
      }),
      /OFFHOST_REMOTE_SHA256_METADATA_MISMATCH/
    );
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('expired Object Lock retention is rejected for remote restore', () => {
  assert.throws(
    () => verifyObjectLockNotExpired({
      'object-lock-mode': 'GOVERNANCE',
      'object-lock-retain-until-date': new Date(Date.now() - 1000).toISOString()
    }, 'GOVERNANCE'),
    /OFFHOST_OBJECT_LOCK_RETENTION_EXPIRED/
  );
});

test('upload failure messages never contain configured credentials', async () => {
  const dir = tmpdir();
  try {
    const artifact = path.join(dir, 'opscore-20261201T000000000000.bundle.aesgcm');
    fs.writeFileSync(artifact, crypto.randomBytes(64), { mode: 0o600 });
    const env = {
      NODE_ENV: 'test',
      OPSC_OFFHOST_TEST_ALLOW_NONLOCKED: '1',
      OPSC_OFFHOST_S3_PROVIDER: 'Rclone',
      OPSC_OFFHOST_S3_ENDPOINT: 'http://127.0.0.1:8080',
      OPSC_OFFHOST_S3_BUCKET: 'opscore-test-bucket',
      OPSC_OFFHOST_S3_ACCESS_KEY_ID: 'unit-redact-access-key-id',
      OPSC_OFFHOST_S3_SECRET_ACCESS_KEY: 'unit-redact-secret-value-9876543210',
      OPSC_OFFHOST_S3_PREFIX: 'acceptance',
      OPSC_OFFHOST_S3_RETENTION_DAYS: '7'
    };
    let caught = '';
    await assert.rejects(
      () => uploadEncryptedBackup(artifact, {
        schemaVersion: 'opscore.self-hosted-backup-bundle.v1',
        env,
        runCommand: async (binary, args, childEnv) => {
          if (args[args.length - 1] === 'version') {
            return { code: 1, stdout: '', stderr: 'auth failed for unit-redact-secret-value-9876543210' };
          }
          throw new Error('UNEXPECTED_COMMAND');
        }
      }),
      error => { caught = String(error && error.message); return true; }
    );
    assert.equal(caught.includes('unit-redact-secret-value-9876543210'), false, 'secret leaked in failure detail');
    assert.equal(caught.includes('unit-redact-access-key-id'), false, 'access key leaked in failure detail');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
