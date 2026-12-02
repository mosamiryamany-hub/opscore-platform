'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const composePath = path.resolve(__dirname, '../docker-compose.self-hosted.yml');

function extractService(text, name) {
  const marker = '\n  ' + name + ':\n';
  const start = text.indexOf(marker);
  if (start < 0) return '';
  const rest = text.slice(start + marker.length);
  const next = rest.search(/\n  [A-Za-z0-9_-]+:\n/);
  return next < 0 ? rest : rest.slice(0, next);
}

test('self-hosted compose isolates DB roles: app never receives migrator or superuser secrets', () => {
  const text = fs.readFileSync(composePath, 'utf8');
  assert.match(text, /opscore_runtime/);
  // The one-shot migration service authenticates as postgres; the restricted\n  // opscore_migrator role is provisioned by the PostgreSQL init script below.\n  assert.match(fs.readFileSync(path.resolve(__dirname, '../docker/postgres-init/10-opscore-roles.sh'), 'utf8'), /opscore_migrator/);
  assert.match(text, /opscore_worker/);

  const appBlock = extractService(text, 'app');
  const workerBlock = extractService(text, 'webhook-worker');
  const migrateBlock = extractService(text, 'migrate');

  assert.ok(appBlock.includes('opscore_runtime'), 'app must use runtime role');
  assert.equal(appBlock.includes('opscore_migrator'), false, 'app must not reference migrator role');
  assert.equal(appBlock.includes('OPSCORE_MIGRATOR_PASSWORD'), false, 'app must not receive migrator password');
  assert.equal(appBlock.includes('POSTGRES_SUPERUSER_PASSWORD'), false, 'app must not receive superuser password');
  assert.equal(appBlock.includes('OPSCORE_WORKER_PASSWORD'), false, 'app must not receive worker password');

  assert.ok(workerBlock.includes('opscore_worker'), 'worker must use worker role');
  assert.equal(workerBlock.includes('opscore_migrator'), false);
  assert.equal(workerBlock.includes('OPSCORE_MIGRATOR_PASSWORD'), false);
  assert.equal(workerBlock.includes('POSTGRES_SUPERUSER_PASSWORD'), false);
  assert.equal(workerBlock.includes('OPSCORE_RUNTIME_PASSWORD'), false, 'worker must not receive runtime password');

  assert.ok(migrateBlock.includes('postgres'), 'one-shot migration service must authenticate as postgres');
  assert.equal(migrateBlock.includes('opscore_migrator'), false, 'migration URL must not use the restricted login for migration 078 role administration');
  assert.equal(migrateBlock.includes('OPSCORE_MIGRATOR_PASSWORD'), false);
  assert.equal(migrateBlock.includes('OPSCORE_RUNTIME_PASSWORD'), false);
  assert.equal(migrateBlock.includes('OPSCORE_WORKER_PASSWORD'), false);
  assert.ok(migrateBlock.includes('POSTGRES_SUPERUSER_PASSWORD'), 'only the one-shot migration service may receive the bootstrap credential');
});

test('self-hosted compose requires distinct password env vars for each role', () => {
  const text = fs.readFileSync(composePath, 'utf8');
  for (const key of [
    'POSTGRES_SUPERUSER_PASSWORD',
    'OPSCORE_RUNTIME_PASSWORD',
    'OPSCORE_MIGRATOR_PASSWORD',
    'OPSCORE_WORKER_PASSWORD'
  ]) {
    assert.ok(text.includes(key), 'missing key ' + key);
    assert.ok(text.includes('${' + key), 'missing interpolation for ' + key);
  }
});

const roleInitPath = path.resolve(__dirname, '../docker/postgres-init/10-opscore-roles.sh');

test('self-hosted migrator cannot inherit owner or SECURITY DEFINER privileges at login', () => {
  const init = fs.readFileSync(roleInitPath, 'utf8');
  assert.match(init, /CREATE ROLE opscore_migrator LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS NOINHERIT PASSWORD/);
  assert.match(init, /ALTER ROLE opscore_migrator LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS NOINHERIT PASSWORD/);
  assert.match(init, /GRANT neondb_owner TO opscore_migrator WITH INHERIT FALSE, SET TRUE/);
  assert.match(init, /explicitly SET ROLE neondb_owner/);
});
