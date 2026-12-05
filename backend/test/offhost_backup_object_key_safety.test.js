'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { buildRemotePath, validateConfig } = require('../scripts/offhost-backup-s3');

const env = {
  NODE_ENV: 'test',
  OPSC_OFFHOST_TEST_ALLOW_NONLOCKED: '1',
  OPSC_OFFHOST_S3_PROVIDER: 'Rclone',
  OPSC_OFFHOST_S3_ENDPOINT: 'http://127.0.0.1:8080',
  OPSC_OFFHOST_S3_BUCKET: 'opscore-test-bucket',
  OPSC_OFFHOST_S3_ACCESS_KEY_ID: 'unit-key-access',
  OPSC_OFFHOST_S3_SECRET_ACCESS_KEY: 'unit-key-secret-value',
  OPSC_OFFHOST_S3_PREFIX: 'acceptance',
  OPSC_OFFHOST_S3_RETENTION_DAYS: '7'
};

test('remote object key rejects hidden and path-injection artifact basenames', () => {
  const config = validateConfig(env);
  const now = new Date('2026-12-01T00:00:00.000Z');
  for (const file of [
    '/tmp/.hidden.bundle.aesgcm',
    '/tmp/bad name.bundle.aesgcm',
    '/tmp/ümlaut.bundle.aesgcm',
    '/tmp/name?query.bundle.aesgcm'
  ]) {
    assert.throws(() => buildRemotePath(config, file, now), /OFFHOST_ARTIFACT_NAME_INVALID/);
  }
});

test('remote object prefix rejects traversal and empty path segments', () => {
  for (const prefix of ['../escape', 'tenant/../escape', 'tenant//backup', './hidden']) {
    assert.throws(
      () => validateConfig({ ...env, OPSC_OFFHOST_S3_PREFIX: prefix }),
      /OFFHOST_PREFIX_INVALID/
    );
  }
});
