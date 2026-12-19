'use strict';

/**
 * Live PostgreSQL 18 acceptance for tenant-pinned billing operational jobs.
 * Requires isolated runtime and cleanup URLs. Never treats SQLite as PostgreSQL.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const crypto = require('node:crypto');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const workerPath = path.resolve(ROOT, 'scripts', 'operational-worker.js');
const url = String(process.env.OPSC_DATABASE_URL || process.env.DATABASE_URL || '').trim();
const cleanupUrl = String(process.env.OPSC_PG_ACCEPTANCE_CLEANUP_URL || '').trim();
const skipReason = url && cleanupUrl ? false : 'isolated PostgreSQL runtime and cleanup URLs are required';

function workerEnv() {
  return {
    ...process.env,
    DATABASE_ENGINE: 'postgres',
    DATABASE_URL: url,
    OPSC_DATABASE_URL: url,
    OPSC_WORKER_QUEUES: 'billing',
    OPSC_WORKER_ONCE: 'true',
    NODE_ENV: 'test'
  };
}

function runWorker(organizationId) {
  const result = spawnSync(process.execPath, [workerPath, '--once', '--organization=' + organizationId], {
    cwd: ROOT,
    env: workerEnv(),
    encoding: 'utf8',
    timeout: 60000
  });
  assert.equal(result.error, undefined, result.error && result.error.message);
  assert.equal(result.status, 0, 'PostgreSQL billing worker failed: ' + String(result.stderr || result.stdout || '').slice(0, 3000));
  return { stdout: String(result.stdout || ''), stderr: String(result.stderr || '') };
}

function runWorkerAsync(organizationId) {
  const { spawn } = require('node:child_process');
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [workerPath, '--once', '--organization=' + organizationId], {
      cwd: ROOT,
      env: workerEnv(),
      stdio: ['ignore', 'pipe', 'pipe']
    });
    let stdout = '', stderr = '';
    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    child.stdout.on('data', chunk => { stdout += chunk; });
    child.stderr.on('data', chunk => { stderr += chunk; });
    child.once('error', reject);
    child.once('close', code => {
      if (code !== 0) return reject(new Error('concurrent PostgreSQL billing worker failed: ' + (stderr + stdout).slice(0, 3000)));
      resolve({ stdout, stderr });
    });
  });
}

test('PostgreSQL billing worker claims only the pinned tenant and records a retry with lease cleanup', { skip: skipReason }, async () => {
  const { Pool } = require('pg');
  const config = require('../src/config');
  const { openDatabase } = require('../src/db-open');
  const { runWithRequest } = require('../src/pg-database-sync');

  const runtimeTarget = new URL(url);
  const cleanupTarget = new URL(cleanupUrl);
  assert.equal(cleanupTarget.hostname, runtimeTarget.hostname);
  assert.equal(cleanupTarget.pathname, runtimeTarget.pathname, 'cleanup must target the exact same disposable acceptance database');

  const admin = new Pool({ connectionString: cleanupUrl, max: 1, connectionTimeoutMillis: 15000, application_name: 'opscore-billing-worker-acceptance-admin' });
  const opened = openDatabase({ ...config, databaseEngine: 'postgres', databaseUrl: url });
  assert.equal(opened.engine, 'postgres');
  assert.equal(opened.postgresRuntimeWired, true);
  const db = opened.db;
  const tenantA = 'billing-worker-a-' + crypto.randomUUID();
  const tenantB = 'billing-worker-b-' + crypto.randomUUID();
  const now = new Date().toISOString();
  const jobA = 'billing-worker-job-a-' + crypto.randomUUID();
  const jobA2 = 'billing-worker-job-a2-' + crypto.randomUUID();
  const jobB = 'billing-worker-job-b-' + crypto.randomUUID();

  function withSystemTenant(organizationId, fn) {
    return runWithRequest(() => {
      db.setSession({ tenantId: organizationId, accessMode: 'system' });
      return fn();
    });
  }

  try {
    const server = withSystemTenant(tenantA, () => db.prepare(
      "SELECT current_setting('server_version') AS server_version"
    ).get());
    assert.match(String(server.server_version), /^18\./, 'acceptance server must be PostgreSQL 18');

    await admin.query(
      'INSERT INTO organizations (id,name,created_at) VALUES ($1,$2,$3),($4,$5,$6)',
      [tenantA, 'Billing Worker Acceptance A', now, tenantB, 'Billing Worker Acceptance B', now]
    );

    for (const [organizationId, jobId] of [[tenantA, jobA], [tenantA, jobA2], [tenantB, jobB]]) {
      withSystemTenant(organizationId, () => db.prepare(`
        INSERT INTO operational_jobs
          (id,organization_id,queue_name,job_type,entity_type,entity_id,payload_json,status,
           attempts,max_attempts,available_at,lease_until,last_error,result_json,created_by,
           created_at,updated_at,completed_at)
        VALUES (?,?, 'billing','invoice_reconciliation','invoice',NULL,?,'queued',
                0,5,?,NULL,NULL,NULL,NULL,?,?,NULL)
      `).run(jobId, organizationId, JSON.stringify({ provider: 'unsupported-fixture-provider' }), now, now, now));
    }
    // Job A is configured to dead-letter on its second failed attempt.
    withSystemTenant(tenantA, () => db.prepare(
      'UPDATE operational_jobs SET max_attempts=2 WHERE id=? AND organization_id=?'
    ).run(jobA, tenantA));

    await Promise.all([runWorkerAsync(tenantA), runWorkerAsync(tenantA)]);

    const a = withSystemTenant(tenantA, () => db.prepare(
      'SELECT status,attempts,lease_until,last_error FROM operational_jobs WHERE id=? AND organization_id=?'
    ).get(jobA, tenantA));
    const a2 = withSystemTenant(tenantA, () => db.prepare(
      'SELECT status,attempts,lease_until,last_error FROM operational_jobs WHERE id=? AND organization_id=?'
    ).get(jobA2, tenantA));
    const b = withSystemTenant(tenantB, () => db.prepare(
      'SELECT status,attempts,lease_until,last_error FROM operational_jobs WHERE id=? AND organization_id=?'
    ).get(jobB, tenantB));

    assert.equal(a.status, 'failed', 'unsupported provider must be retried, not marked completed');
    assert.equal(Number(a.attempts), 1, 'claim increments attempts exactly once');
    assert.equal(a.lease_until, null, 'failed job must release its lease');
    assert.equal(a.last_error, 'BILLING_RECONCILIATION_PROVIDER_UNSUPPORTED');
    assert.equal(a2.status, 'failed', 'concurrent workers must claim the second tenant-A job exactly once');
    assert.equal(Number(a2.attempts), 1);
    assert.equal(a2.lease_until, null);
    assert.equal(a2.last_error, 'BILLING_RECONCILIATION_PROVIDER_UNSUPPORTED');
    assert.equal(b.status, 'queued', 'tenant A worker must not claim or mutate tenant B job');
    assert.equal(Number(b.attempts), 0);
    assert.equal(b.lease_until, null);

    // Make only job A due again; the worker must reclaim `failed` and dead-letter it at max_attempts.
    withSystemTenant(tenantA, () => db.prepare(
      'UPDATE operational_jobs SET available_at=? WHERE id=? AND organization_id=?'
    ).run(new Date(Date.now() - 1000).toISOString(), jobA, tenantA));
    withSystemTenant(tenantA, () => db.prepare(
      'UPDATE operational_jobs SET available_at=? WHERE id=? AND organization_id=?'
    ).run(new Date(Date.now() + 3600_000).toISOString(), jobA2, tenantA));
    runWorker(tenantA);
    const retried = withSystemTenant(tenantA, () => db.prepare(
      'SELECT status,attempts,lease_until,last_error FROM operational_jobs WHERE id=? AND organization_id=?'
    ).get(jobA, tenantA));
    assert.equal(retried.status, 'dead_letter', 'second failed attempt must enter dead-letter state');
    assert.equal(Number(retried.attempts), 2, 'retry claim increments attempts exactly once');
    assert.equal(retried.lease_until, null, 'dead-letter transition must release its lease');
    assert.equal(retried.last_error, 'BILLING_RECONCILIATION_PROVIDER_UNSUPPORTED');
  } finally {
    try {
      await admin.query('DELETE FROM organizations WHERE id = ANY($1::text[])', [[tenantA, tenantB]]);
    } finally {
      await admin.end();
      db.close();
    }
  }
});
