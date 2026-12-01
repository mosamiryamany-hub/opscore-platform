'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  BUNDLE_SCHEMA,
  buildBundlePackEnvironment,
  hasOffhostConfiguration,
  parseBackupRequired,
  parsePackSummary,
  shouldUploadOffhost
} = require('../scripts/self-hosted-offhost-backup');

test('bundle pack child receives only its required secrets and storage settings', () => {
  const env = {
    PATH: '/usr/bin',
    HOME: '/home/opscore',
    NODE_ENV: 'production',
    OPSC_BACKUP_ENCRYPTION_KEY: 'backup-key-material',
    OPSC_BACKUP_MAX_TOTAL_BYTES: '4096',
    OPSC_BACKUP_TMP_DIR: '/secure-scratch',
    OPSC_FILES_VOLUME_ROOT: '/var/lib/opscore/files',
    OPSC_REPOSITORY_PATH: '/var/lib/opscore/files/.opscore/active',
    OPSC_OFFHOST_S3_ACCESS_KEY_ID: 'must-not-cross-process-boundary',
    OPSC_OFFHOST_S3_SECRET_ACCESS_KEY: 'must-not-cross-process-boundary',
    AWS_SECRET_ACCESS_KEY: 'must-not-cross-process-boundary',
    OPSCORE_RUNTIME_PASSWORD: 'must-not-cross-process-boundary',
    DATABASE_URL: 'must-not-cross-process-boundary'
  };
  const child = buildBundlePackEnvironment(env);
  assert.equal(child.OPSC_BACKUP_ENCRYPTION_KEY, 'backup-key-material');
  assert.equal(child.OPSC_BACKUP_MAX_TOTAL_BYTES, '4096');
  assert.equal(child.OPSC_FILES_VOLUME_ROOT, '/var/lib/opscore/files');
  assert.equal(child.PATH, '/usr/bin');
  assert.equal(child.NODE_ENV, 'production');
  for (const key of [
    'OPSC_OFFHOST_S3_ACCESS_KEY_ID',
    'OPSC_OFFHOST_S3_SECRET_ACCESS_KEY',
    'AWS_SECRET_ACCESS_KEY',
    'OPSCORE_RUNTIME_PASSWORD',
    'DATABASE_URL'
  ]) assert.equal(Object.hasOwn(child, key), false, key + ' must not reach the bundle builder');
});

test('paired bundle off-host policy defaults to local-only when no destination is configured', () => {
  const env = {
    OPSC_OFFHOST_BACKUP_REQUIRED: 'false',
    OPSC_OFFHOST_S3_PROVIDER: '',
    OPSC_OFFHOST_S3_ENDPOINT: '',
    OPSC_OFFHOST_S3_BUCKET: '',
    OPSC_OFFHOST_S3_ACCESS_KEY_ID: '',
    OPSC_OFFHOST_S3_SECRET_ACCESS_KEY: ''
  };
  assert.equal(parseBackupRequired(env.OPSC_OFFHOST_BACKUP_REQUIRED), false);
  assert.equal(hasOffhostConfiguration(env), false);
  assert.equal(shouldUploadOffhost(env), false);
});

test('false AWS env-auth defaults do not accidentally enable off-host upload', () => {
  const env = {
    OPSC_OFFHOST_BACKUP_REQUIRED: 'false',
    OPSC_OFFHOST_S3_PROVIDER: '',
    OPSC_OFFHOST_S3_ENDPOINT: '',
    OPSC_OFFHOST_S3_BUCKET: '',
    OPSC_OFFHOST_S3_ACCESS_KEY_ID: '',
    OPSC_OFFHOST_S3_SECRET_ACCESS_KEY: '',
    OPSC_OFFHOST_S3_USE_ENV_AUTH: 'false'
  };
  assert.equal(hasOffhostConfiguration(env), false);
  assert.equal(shouldUploadOffhost(env), false);
});

test('true or malformed non-empty destination settings still trigger fail-closed upload validation', () => {
  assert.equal(hasOffhostConfiguration({
    OPSC_OFFHOST_S3_USE_ENV_AUTH: 'true'
  }), true);
  assert.equal(hasOffhostConfiguration({
    OPSC_OFFHOST_S3_BUCKET: 'opscore-backups'
  }), true);
  assert.equal(hasOffhostConfiguration({
    OPSC_OFFHOST_S3_USE_ENV_AUTH: 'enabled'
  }), true);
});

test('required backup flag accepts only explicit boolean spellings', () => {
  assert.equal(parseBackupRequired('true'), true);
  assert.equal(parseBackupRequired('1'), true);
  assert.equal(parseBackupRequired('yes'), true);
  assert.equal(parseBackupRequired('false'), false);
  assert.equal(parseBackupRequired('0'), false);
  assert.equal(parseBackupRequired(undefined), false);
  assert.throws(() => parseBackupRequired('enabled'), /OFFHOST_BACKUP_REQUIRED_INVALID/);
  assert.throws(() => parseBackupRequired('sometimes'), /OFFHOST_BACKUP_REQUIRED_INVALID/);
});

test('any partial off-host destination configuration triggers the uploader and fails closed there', () => {
  const env = {
    OPSC_OFFHOST_BACKUP_REQUIRED: 'false',
    OPSC_OFFHOST_S3_ENDPOINT: 'https://objects.example.invalid'
  };
  assert.equal(hasOffhostConfiguration(env), true);
  assert.equal(shouldUploadOffhost(env), true);
});

test('explicit required mode triggers uploader even when all provider fields are absent', () => {
  const env = { OPSC_OFFHOST_BACKUP_REQUIRED: 'true' };
  assert.equal(hasOffhostConfiguration(env), false);
  assert.equal(shouldUploadOffhost(env), true);
});

test('paired pack attestation accepts only a complete authenticated bundle result', () => {
  const summary = {
    status: 'PASS',
    schemaVersion: BUNDLE_SCHEMA,
    encryption: 'AES-256-GCM',
    fullBundleAuthenticated: true,
    databaseBytes: 100,
    files: 2,
    fileBytes: 50,
    totalPayloadBytes: 150,
    bundleBytes: 220,
    bundleSha256: 'a'.repeat(64)
  };
  assert.deepEqual(parsePackSummary(JSON.stringify(summary) + '\n'), summary);
  assert.throws(
    () => parsePackSummary(JSON.stringify({ ...summary, schemaVersion: 'opscore.encrypted-postgres-backup.v1' })),
    /OFFHOST_PAIRED_BUNDLE_PACK_ATTESTATION_MISSING/
  );
  assert.throws(
    () => parsePackSummary(JSON.stringify({ ...summary, fullBundleAuthenticated: false })),
    /OFFHOST_PAIRED_BUNDLE_PACK_ATTESTATION_MISSING/
  );
  assert.throws(
    () => parsePackSummary(JSON.stringify({ ...summary, bundleSha256: 'not-a-digest' })),
    /OFFHOST_PAIRED_BUNDLE_PACK_ATTESTATION_MISSING/
  );
});
