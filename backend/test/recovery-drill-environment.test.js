'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const freshness = require('../scripts/backup-freshness-gate');
const recovery = require('../scripts/run-recovery-drill');

test('backup listing subprocess receives only defined AWS credentials and safe runtime defaults', () => {
  const env = freshness.awsEnvironment({
    AWS_ACCESS_KEY_ID: 'test-access',
    AWS_SECRET_ACCESS_KEY: 'test-secret',
    AWS_SESSION_TOKEN: undefined,
    AWS_DEFAULT_REGION: 'us-east-1',
    AWS_PROFILE: 'untrusted-profile',
    OPSC_B2_BUCKET: 'sensitive-bucket',
    OPSC_BACKUP_ENCRYPTION_KEY: 'do-not-pass',
    HOME: '/tmp/test-home'
  });
  assert.deepEqual(env, {
    AWS_EC2_METADATA_DISABLED: 'true',
    AWS_CONFIG_FILE: '/dev/null',
    AWS_SHARED_CREDENTIALS_FILE: '/dev/null',
    PATH: '/usr/local/bin:/usr/bin:/bin',
    HOME: '/tmp',
    AWS_ACCESS_KEY_ID: 'test-access',
    AWS_SECRET_ACCESS_KEY: 'test-secret',
    AWS_DEFAULT_REGION: 'us-east-1'
  });
  assert.equal(Object.hasOwn(env, 'AWS_SESSION_TOKEN'), false);
  assert.equal(Object.hasOwn(env, 'OPSC_BACKUP_ENCRYPTION_KEY'), false);
  assert.equal(env.AWS_CONFIG_FILE, '/dev/null');
  assert.equal(env.AWS_SHARED_CREDENTIALS_FILE, '/dev/null');
});

test('B2 subprocess environment fails closed when required credentials are absent', () => {
  assert.throws(() => freshness.awsEnvironment({
    AWS_ACCESS_KEY_ID: 'id',
    AWS_SECRET_ACCESS_KEY: '',
    AWS_DEFAULT_REGION: 'us-east-1'
  }), /BACKUP_FRESHNESS_B2_CREDENTIALS_REQUIRED/);
  assert.throws(() => recovery.awsEnvironment({
    AWS_ACCESS_KEY_ID: 'id',
    AWS_SECRET_ACCESS_KEY: 'secret',
    AWS_DEFAULT_REGION: undefined
  }), /RECOVERY_DRILL_B2_CREDENTIALS_REQUIRED/);
});

test('recovery download receives required B2 credentials but never the plaintext backup key', () => {
  const env = recovery.awsEnvironment({
    AWS_ACCESS_KEY_ID: 'b2-access',
    AWS_SECRET_ACCESS_KEY: 'b2-secret',
    AWS_SESSION_TOKEN: '',
    AWS_DEFAULT_REGION: 'us-west-004',
    OPSC_BACKUP_ENCRYPTION_KEY: 'secret-key',
    OPSC_B2_BUCKET: 'opscore-backups',
    DATABASE_URL: 'postgres://should-not-be-present'
  });
  assert.equal(env.AWS_ACCESS_KEY_ID, 'b2-access');
  assert.equal(env.AWS_SECRET_ACCESS_KEY, 'b2-secret');
  assert.equal(env.AWS_DEFAULT_REGION, 'us-west-004');
  assert.equal(env.AWS_EC2_METADATA_DISABLED, 'true');
  assert.equal(Object.hasOwn(env, 'AWS_SESSION_TOKEN'), false);
  assert.equal(Object.hasOwn(env, 'OPSC_BACKUP_ENCRYPTION_KEY'), false);
  assert.equal(Object.hasOwn(env, 'OPSC_B2_BUCKET'), false);
  assert.equal(Object.hasOwn(env, 'DATABASE_URL'), false);
});

test('disposable PostgreSQL restore child receives only runtime and Docker connection variables', () => {
  const env = recovery.restoreEnvironment({
    PATH: '/custom/bin',
    HOME: '/tmp/restore-home',
    RUNNER_TEMP: '/tmp/runner',
    TMPDIR: '/tmp/isolated',
    DOCKER_HOST: 'unix:///var/run/docker.sock',
    DOCKER_CONTEXT: 'ci',
    DOCKER_CONFIG: '/tmp/docker-config',
    GITHUB_RUN_ID: '123',
    AWS_ACCESS_KEY_ID: 'b2-access',
    AWS_SECRET_ACCESS_KEY: 'b2-secret',
    AWS_SESSION_TOKEN: 'b2-session',
    OPSC_BACKUP_ENCRYPTION_KEY: 'secret-key',
    OPSC_B2_BUCKET: 'opscore-backups',
    DATABASE_URL: 'postgres://should-not-be-present',
    SONAR_TOKEN: 'should-not-be-present'
  });
  assert.deepEqual(env, {
    PATH: '/custom/bin',
    HOME: '/tmp/restore-home',
    TMPDIR: '/tmp/isolated',
    RUNNER_TEMP: '/tmp/runner',
    GITHUB_RUN_ID: '123',
    DOCKER_HOST: 'unix:///var/run/docker.sock',
    DOCKER_CONTEXT: 'ci',
    DOCKER_CONFIG: '/tmp/docker-config'
  });
  for (const name of [
    'AWS_ACCESS_KEY_ID', 'AWS_SECRET_ACCESS_KEY', 'AWS_SESSION_TOKEN',
    'OPSC_BACKUP_ENCRYPTION_KEY', 'OPSC_B2_BUCKET', 'DATABASE_URL', 'SONAR_TOKEN'
  ]) assert.equal(Object.hasOwn(env, name), false, 'unexpected child environment variable ' + name);
});
