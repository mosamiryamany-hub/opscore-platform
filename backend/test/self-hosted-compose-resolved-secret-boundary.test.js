'use strict';

/**
 * WS-03 / A1 — the boundary must be proven on the RESOLVED compose model,
 * not on the YAML text. PR #572's check passed while every service still
 * received `env_file: .env.self-hosted`, i.e. all four role passwords.
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const { evaluateResolvedServices, parseEnvFile, SECRET_KEYS, APP_SECRET_KEYS } = require('../scripts/assert-compose-secret-boundary.js');

const backendRoot = path.resolve(__dirname, '..');
const composePath = path.join(backendRoot, 'docker-compose.self-hosted.yml');
const scriptPath = path.join(backendRoot, 'scripts', 'assert-compose-secret-boundary.js');

test('no self-hosted service inherits a shared env_file', () => {
  const text = fs.readFileSync(composePath, 'utf8');
  assert.equal(
    /(^|\n)\s*env_file:\s*(\n|\r|$)/m.test(text),
    false,
    'docker-compose.self-hosted.yml must not use env_file: any shared file leaks every role secret to every service'
  );
});

test('resolved services must not expose foreign role secrets (negative fixture)', () => {
  const leaked = {
    app: {
      OPSC_DATABASE_URL: 'postgresql://opscore_runtime:runtimesecretvalue@db:5432/opscore',
      OPSCORE_MIGRATOR_PASSWORD: 'migratorsecretvalue',
      OPSCORE_WORKER_PASSWORD: 'workersecretvalue',
      POSTGRES_SUPERUSER_PASSWORD: 'superusersecretvalue'
    },
    migrate: {
      OPSCORE_MIGRATOR_PASSWORD: 'migratorsecretvalue',
      OPSC_TENANT_CONTEXT_HMAC_KEY: 'tenant-context-secret-value-32-bytes'
    },
    'webhook-worker': { DATABASE_URL: 'postgresql://opscore_worker:workersecretvalue@db:5432/opscore', OPSC_TOKEN_FP_KEY: 'token-fingerprint-secret-32-bytes' },
    db: {
      POSTGRES_SUPERUSER_PASSWORD: 'superusersecretvalue',
      OPSCORE_RUNTIME_PASSWORD: 'runtimesecretvalue',
      OPSCORE_MIGRATOR_PASSWORD: 'migratorsecretvalue',
      OPSCORE_WORKER_PASSWORD: 'workersecretvalue',
      OPSC_TOKEN_FP_KEY: 'token-fingerprint-secret-32-bytes'
    }
  };
  const secrets = {
    POSTGRES_SUPERUSER_PASSWORD: 'superusersecretvalue',
    OPSCORE_MIGRATOR_PASSWORD: 'migratorsecretvalue',
    OPSCORE_RUNTIME_PASSWORD: 'runtimesecretvalue',
    OPSCORE_WORKER_PASSWORD: 'workersecretvalue',
    OPSC_TOKEN_FP_KEY: 'token-fingerprint-secret-32-bytes',
    OPSC_TENANT_CONTEXT_HMAC_KEY: 'tenant-context-secret-value-32-bytes'
  };
  const result = evaluateResolvedServices(leaked, secrets);
  assert.equal(result.ok, false, 'a leaking resolved model must be rejected');
  const appKeys = result.violations.filter((v) => v.service === 'app').map((v) => v.key);
  assert.ok(appKeys.includes('OPSCORE_MIGRATOR_PASSWORD'));
  assert.ok(appKeys.includes('OPSCORE_WORKER_PASSWORD'));
  assert.ok(appKeys.includes('POSTGRES_SUPERUSER_PASSWORD'));
  assert.ok(result.violations.some((v) => v.service === 'migrate' && v.key === 'OPSC_TENANT_CONTEXT_HMAC_KEY'));
  assert.ok(result.violations.some((v) => v.service === 'db' && v.key === 'OPSC_TOKEN_FP_KEY'));
});

test('resolved services with a clean boundary are accepted (positive fixture)', () => {
  const clean = {
    db: {
      POSTGRES_SUPERUSER_PASSWORD: 'superusersecretvalue',
      OPSCORE_RUNTIME_PASSWORD: 'runtimesecretvalue',
      OPSCORE_MIGRATOR_PASSWORD: 'migratorsecretvalue',
      OPSCORE_WORKER_PASSWORD: 'workersecretvalue'
    },
    migrate: { OPSC_MIGRATION_DATABASE_URL: 'postgresql://opscore_migrator:migratorsecretvalue@db:5432/opscore' },
    app: {
      OPSC_DATABASE_URL: 'postgresql://opscore_runtime:runtimesecretvalue@db:5432/opscore',
      OPSC_TOKEN_FP_KEY: 'token-fingerprint-secret-32-bytes',
      OPSC_TENANT_CONTEXT_HMAC_KEY: 'tenant-context-secret-value-32-bytes'
    },
    'webhook-worker': {
      DATABASE_URL: 'postgresql://opscore_worker:workersecretvalue@db:5432/opscore',
      OPSC_TOKEN_FP_KEY: 'token-fingerprint-secret-32-bytes',
      OPSC_TENANT_CONTEXT_HMAC_KEY: 'tenant-context-secret-value-32-bytes'
    },
    'backup-tools': {
      OPSC_BACKUP_ENCRYPTION_KEY: 'dedicated-backup-key-material-32-bytes',
      OPSC_OFFHOST_S3_ACCESS_KEY_ID: 'offhost-access-key',
      OPSC_OFFHOST_S3_SECRET_ACCESS_KEY: 'offhost-secret-key-material',
      OPSC_OFFHOST_S3_SESSION_TOKEN: 'offhost-session-token',
      AWS_ACCESS_KEY_ID: 'aws-access-key',
      AWS_SECRET_ACCESS_KEY: 'aws-secret-key-material',
      AWS_SESSION_TOKEN: 'aws-session-token',
      AWS_CONTAINER_AUTHORIZATION_TOKEN: 'aws-container-auth-token'
    },
    caddy: { OPSCORE_PUBLIC_HOST: 'localhost' }
  };
  const secrets = {
    POSTGRES_SUPERUSER_PASSWORD: 'superusersecretvalue',
    OPSCORE_MIGRATOR_PASSWORD: 'migratorsecretvalue',
    OPSCORE_RUNTIME_PASSWORD: 'runtimesecretvalue',
    OPSCORE_WORKER_PASSWORD: 'workersecretvalue',
    OPSC_TOKEN_FP_KEY: 'token-fingerprint-secret-32-bytes',
    OPSC_TENANT_CONTEXT_HMAC_KEY: 'tenant-context-secret-value-32-bytes'
  };
  const result = evaluateResolvedServices(clean, secrets);
  assert.deepEqual(APP_SECRET_KEYS, ['OPSC_TOKEN_FP_KEY', 'OPSC_TENANT_CONTEXT_HMAC_KEY', 'OPSC_TENANT_CONTEXT_KEY_JSON']);
  assert.deepEqual(result.violations, []);
  assert.equal(result.ok, true);
});

test('env file parser reads the four role passwords without leaking defaults', () => {
  const parsed = parseEnvFile([
    '# comment',
    'POSTGRES_SUPERUSER_PASSWORD=abc12345',
    'OPSCORE_RUNTIME_PASSWORD="quoted-value-1"',
    "OPSCORE_MIGRATOR_PASSWORD='quoted-value-2'",
    'OPSCORE_WORKER_PASSWORD=plain-value-3'
  ].join('\n'));
  assert.equal(parsed.POSTGRES_SUPERUSER_PASSWORD, 'abc12345');
  assert.equal(parsed.OPSCORE_RUNTIME_PASSWORD, 'quoted-value-1');
  assert.equal(parsed.OPSCORE_MIGRATOR_PASSWORD, 'quoted-value-2');
  assert.equal(parsed.OPSCORE_WORKER_PASSWORD, 'plain-value-3');
});

test('the real compose configuration resolves to a compliant boundary', (t) => {
  const envFile = process.env.OPSCORE_SELF_HOSTED_ENV_FILE || path.join(backendRoot, '.env.self-hosted');
  if (!fs.existsSync(envFile)) {
    t.skip('no self-hosted env file in this environment; resolved check runs in CI');
    return;
  }
  const res = spawnSync(process.execPath, [scriptPath, composePath, envFile], { encoding: 'utf8' });
  if (res.status === 2) {
    t.skip('docker compose CLI unavailable; resolved check runs in CI');
    return;
  }
  assert.equal(res.status, 0, 'secret boundary must PASS on the resolved compose model:\n' + (res.stdout || '') + (res.stderr || ''));
  const report = JSON.parse(res.stdout);
  assert.equal(report.status, 'PASS');
  const appEntry = report.servicesScanned.find((s) => s.service === 'app');
  assert.ok(appEntry, 'app must be present in the resolved model');
  assert.equal(appEntry.forbiddenKeysChecked, SECRET_KEYS.length - 4);
});
test('backup and off-host object-storage credentials are isolated to backup-tools (negative fixture)', () => {
  const services = {
    app: {
      OPSC_BACKUP_ENCRYPTION_KEY: 'backup-secret-value-32-bytes',
      OPSC_OFFHOST_S3_SECRET_ACCESS_KEY: 'offhost-secret-value-32-bytes'
    },
    'backup-tools': {
      OPSC_BACKUP_ENCRYPTION_KEY: 'backup-secret-value-32-bytes',
      OPSC_OFFHOST_S3_ACCESS_KEY_ID: 'offhost-access-key',
      OPSC_OFFHOST_S3_SECRET_ACCESS_KEY: 'offhost-secret-value-32-bytes'
    }
  };
  const result = evaluateResolvedServices(services, {
    OPSC_BACKUP_ENCRYPTION_KEY: 'backup-secret-value-32-bytes',
    OPSC_OFFHOST_S3_SECRET_ACCESS_KEY: 'offhost-secret-value-32-bytes'
  });
  assert.equal(result.ok, false);
  assert.ok(result.violations.some(v => v.service === 'app' && v.key === 'OPSC_BACKUP_ENCRYPTION_KEY'));
  assert.ok(result.violations.some(v => v.service === 'app' && v.key === 'OPSC_OFFHOST_S3_SECRET_ACCESS_KEY'));
  assert.equal(result.violations.some(v => v.service === 'backup-tools'), false,
    'the one-shot maintenance service may receive the dedicated backup and S3 credentials');
});
