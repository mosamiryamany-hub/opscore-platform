'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { validateConfig } = require('../scripts/offhost-backup-s3');
function env(overrides = {}) {
  return {
    NODE_ENV: 'production',
    OPSC_OFFHOST_S3_PROVIDER: 'Other',
    OPSC_OFFHOST_S3_ENDPOINT: 'https://s3.us-east-005.backblazeb2.com',
    OPSC_OFFHOST_S3_BUCKET: 'opscore-test-backups',
    OPSC_OFFHOST_S3_ACCESS_KEY_ID: 'synthetic-unit-key-id',
    OPSC_OFFHOST_S3_SECRET_ACCESS_KEY: 'synthetic-unit-secret-not-a-credential',
    OPSC_OFFHOST_S3_RETENTION_DAYS: '1',
    OPSC_OFFHOST_S3_OBJECT_LOCK_MODE: 'GOVERNANCE',
    ...overrides
  };
}
test('B2 mismatched signing region fails before remote IO', () => {
  assert.throws(() => validateConfig(env({ OPSC_OFFHOST_S3_REGION: 'us-west-004' })),
    /OFFHOST_B2_ENDPOINT_REGION_MISMATCH/);
});
test('B2 derives the signing region from its endpoint if omitted', () => {
  assert.equal(validateConfig(env()).region, 'us-east-005');
});
test('B2 resolves auto to its actual endpoint region', () => {
  assert.equal(validateConfig(env({ OPSC_OFFHOST_S3_REGION: 'auto' })).region, 'us-east-005');
});
test('B2 keeps an explicitly matching signing region and locking policy', () => {
  const c = validateConfig(env({ OPSC_OFFHOST_S3_REGION: 'us-east-005' }));
  assert.equal(c.region, 'us-east-005');
  assert.equal(c.objectLockMode, 'GOVERNANCE');
  assert.equal(c.retentionDays, 1);
  assert.equal(c.forcePathStyle, true);
});
test('B2 other valid regions are not hardcoded to this account', () => {
  assert.equal(validateConfig(env({ OPSC_OFFHOST_S3_ENDPOINT: 'https://s3.eu-central-003.backblazeb2.com' })).region,
    'eu-central-003');
});
test('lookalike hosts cannot trigger B2 region inference', () => {
  for (const endpoint of ['https://s3.us-east-005.backblazeb2.com.example.invalid',
    'https://s3.us-east-005.backblazeb2xcom.example.invalid']) {
    assert.equal(validateConfig(env({ OPSC_OFFHOST_S3_ENDPOINT: endpoint })).region, 'auto');
  }
});
test('non-B2 endpoint semantics remain unchanged', () => {
  assert.equal(validateConfig(env({ OPSC_OFFHOST_S3_ENDPOINT: 'https://storage.example.invalid' })).region, 'auto');
  assert.equal(validateConfig(env({ OPSC_OFFHOST_S3_ENDPOINT: 'https://storage.example.invalid', OPSC_OFFHOST_S3_REGION: 'custom-1' })).region, 'custom-1');
});
test('region resolution does not bypass mandatory retention controls', () => {
  assert.throws(() => validateConfig(env({ OPSC_OFFHOST_S3_OBJECT_LOCK_MODE: '' })), /OFFHOST_OBJECT_LOCK_MODE_REQUIRED/);
  assert.throws(() => validateConfig(env({ OPSC_OFFHOST_S3_RETENTION_DAYS: '0' })), /OFFHOST_RETENTION_DAYS_INVALID/);
});
