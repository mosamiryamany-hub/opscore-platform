'use strict';
/**
 * Live PostgreSQL acceptance for the commerce order inbox worker.
 * Requires a real DATABASE_URL / OPSC_DATABASE_URL (PostgreSQL 18 preferred).
 * Never treats SQLite success as PostgreSQL success.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');

const workerPath = path.resolve(__dirname, '../scripts/commerce-order-inbox-worker.js');
const root = path.resolve(__dirname, '..');
const url = String(process.env.OPSC_DATABASE_URL || process.env.DATABASE_URL || '').trim();
const skipReason = url ? false : 'OPSC_DATABASE_URL/DATABASE_URL not set — PostgreSQL worker acceptance deferred';

test('postgres worker --once does not emit NOT_IMPLEMENTED and reports engine=postgres', { skip: skipReason }, () => {
  const result = spawnSync(process.execPath, [workerPath, '--once'], {
    cwd: root,
    env: {
      ...process.env,
      DATABASE_ENGINE: 'postgres',
      DATABASE_URL: url,
      OPSC_DATABASE_URL: url,
      // Non-production path still uses verified TLS by default in adapter when sslmode set
      NODE_ENV: process.env.NODE_ENV || 'test'
    },
    encoding: 'utf8',
    timeout: 60000
  });
  const combined = String(result.stdout || '') + String(result.stderr || '');
  assert.doesNotMatch(combined, /OPSC_POSTGRES_INBOX_WORKER_NOT_IMPLEMENTED/);
  if (result.status !== 0) {
    // Surface real connection/TLS/schema failures instead of masking them
    assert.fail('postgres worker --once failed: ' + combined.slice(0, 1500));
  }
  const payload = JSON.parse(result.stdout);
  assert.equal(payload.mode, 'once');
  assert.equal(payload.engine, 'postgres');
  assert.equal(payload.postgresRuntimeWired, true);
  assert.ok(Array.isArray(payload.report));
});

test('source gate remains free of hard postgres reject', () => {
  const source = fs.readFileSync(workerPath, 'utf8');
  assert.doesNotMatch(source, /OPSC_POSTGRES_INBOX_WORKER_NOT_IMPLEMENTED/);
  assert.match(source, /openDatabase/);
});
