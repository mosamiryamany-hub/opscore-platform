'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { buildRemotePath, validateConfig } = require('../scripts/offhost-backup-s3');

const config = validateConfig({
  NODE_ENV: 'test',
  OPSC_OFFHOST_TEST_ALLOW_NONLOCKED: '1',
  OPSC_OFFHOST_S3_PROVIDER: 'Rclone',
  OPSC_OFFHOST_S3_ENDPOINT: 'http://127.0.0.1:8080',
  OPSC_OFFHOST_S3_BUCKET: 'opscore-test-bucket',
  OPSC_OFFHOST_S3_ACCESS_KEY_ID: 'unit-date-access-key',
  OPSC_OFFHOST_S3_SECRET_ACCESS_KEY: 'unit-date-secret-key-value',
  OPSC_OFFHOST_S3_PREFIX: 'acceptance',
  OPSC_OFFHOST_S3_RETENTION_DAYS: '7'
});

test('remote object path uses UTC month partition at November/December boundary', () => {
  const before = buildRemotePath(config, '/tmp/backup.bundle.aesgcm', new Date('2026-11-30T23:59:59.999Z'));
  const after = buildRemotePath(config, '/tmp/backup.bundle.aesgcm', new Date('2026-12-01T00:00:00.000Z'));
  assert.equal(before, 'opscore:opscore-test-bucket/acceptance/2026/11/backup.bundle.aesgcm');
  assert.equal(after, 'opscore:opscore-test-bucket/acceptance/2026/12/backup.bundle.aesgcm');
});

test('remote object path uses UTC year partition at December/January boundary', () => {
  const before = buildRemotePath(config, '/tmp/backup.bundle.aesgcm', new Date('2026-12-31T23:59:59.999Z'));
  const after = buildRemotePath(config, '/tmp/backup.bundle.aesgcm', new Date('2027-01-01T00:00:00.000Z'));
  assert.equal(before, 'opscore:opscore-test-bucket/acceptance/2026/12/backup.bundle.aesgcm');
  assert.equal(after, 'opscore:opscore-test-bucket/acceptance/2027/01/backup.bundle.aesgcm');
});

test('remote object path is independent of runner local timezone', () => {
  const instant = new Date('2027-01-01T00:15:00+02:00');
  assert.equal(
    buildRemotePath(config, '/tmp/backup.bundle.aesgcm', instant),
    'opscore:opscore-test-bucket/acceptance/2026/12/backup.bundle.aesgcm'
  );
});
