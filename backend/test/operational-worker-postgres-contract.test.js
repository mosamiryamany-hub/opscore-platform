'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const workerSource = fs.readFileSync(path.join(ROOT, 'scripts', 'operational-worker.js'), 'utf8');

test('PostgreSQL operational worker is tenant-pinned and restricted to billing reconciliation', () => {
  assert.match(workerSource, /OPSC_POSTGRES_WORKER_ORGANIZATION_REQUIRED/);
  assert.match(workerSource, /OPSC_POSTGRES_WORKER_BILLING_QUEUE_ONLY/);
  assert.match(workerSource, /db\.setSession\(\{ tenantId, accessMode: 'system' \}\)/);
  assert.match(workerSource, /WHERE organization_id = \? AND queue_name = 'billing'/);
  assert.match(workerSource, /FOR UPDATE SKIP LOCKED/);
  assert.match(workerSource, /status IN \\('queued','failed','processing'\\)/, 'due failed jobs must be eligible for retry');
  assert.match(workerSource, /const backoffSeconds = Math\\.min/);
  assert.match(workerSource, /'dead_letter'/);
  assert.match(workerSource, /WHERE id = \? AND organization_id = \? AND status = 'processing' AND lease_until = \?/);
  assert.match(workerSource, /BILLING_RECONCILIATION_CREATOR_REQUIRED/);
  assert.doesNotMatch(workerSource, /OPSC_POSTGRES_WORKER_NOT_IMPLEMENTED/);
});

test('PostgreSQL worker fails closed before opening a database when organization is absent', () => {
  const result = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'operational-worker.js'), '--once'], {
    cwd: ROOT,
    encoding: 'utf8',
    timeout: 10000,
    env: {
      ...process.env,
      NODE_ENV: 'test',
      DATABASE_ENGINE: 'postgres',
      OPSC_DATABASE_URL: 'postgres://unit-test.invalid/opscore',
      DATABASE_URL: 'postgres://unit-test.invalid/opscore',
      OPSC_WORKER_QUEUES: 'billing'
    }
  });
  assert.equal(result.error, undefined, result.error && result.error.message);
  assert.equal(result.status, 1, result.stderr);
  assert.match(result.stderr, /OPSC_POSTGRES_WORKER_ORGANIZATION_REQUIRED/);
});

test('PostgreSQL worker rejects non-billing queues before opening a database', () => {
  const result = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'operational-worker.js'), '--organization=tenant-fixture', '--once'], {
    cwd: ROOT,
    encoding: 'utf8',
    timeout: 10000,
    env: {
      ...process.env,
      NODE_ENV: 'test',
      DATABASE_ENGINE: 'postgres',
      OPSC_DATABASE_URL: 'postgres://unit-test.invalid/opscore',
      DATABASE_URL: 'postgres://unit-test.invalid/opscore',
      OPSC_WORKER_QUEUES: 'billing,support'
    }
  });
  assert.equal(result.error, undefined, result.error && result.error.message);
  assert.equal(result.status, 1, result.stderr);
  assert.match(result.stderr, /OPSC_POSTGRES_WORKER_BILLING_QUEUE_ONLY/);
});
