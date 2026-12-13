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
  assert.match(text, /opscore_migrator/);
  assert.match(text, /opscore_worker/);

  const appBlock = extractService(text, 'app');
  const workerBlock = extractService(text, 'webhook-worker');
  const migrateBlock = extractService(text, 'migrate');
  const backupBlock = extractService(text, 'backup-tools');

  assert.ok(appBlock.includes('opscore_runtime'), 'app must use runtime role');
  assert.equal(appBlock.includes('opscore_migrator'), false, 'app must not reference migrator role');
  assert.equal(appBlock.includes('OPSCORE_MIGRATOR_PASSWORD'), false, 'app must not receive migrator password');
  assert.equal(appBlock.includes('POSTGRES_SUPERUSER_PASSWORD'), false, 'app must not receive superuser password');
  assert.equal(appBlock.includes('OPSCORE_WORKER_PASSWORD'), false, 'app must not receive worker password');

  assert.ok(workerBlock.includes('opscore_worker'), 'worker must use worker role');
  assert.ok(appBlock.includes('OPSC_TOKEN_FP_KEY'), 'app must receive the dedicated opaque-token fingerprint key');
  assert.ok(workerBlock.includes('OPSC_TOKEN_FP_KEY'), 'webhook worker must share the same opaque-token fingerprint key');
  assert.ok(appBlock.includes('OPSC_TENANT_CONTEXT_HMAC_KEY'), 'app must receive the signed tenant-context key');
  assert.ok(workerBlock.includes('OPSC_TENANT_CONTEXT_HMAC_KEY'), 'webhook worker must receive the signed tenant-context key');
  assert.ok(appBlock.includes('OPSC_TENANT_CONTEXT_KEY_ID'), 'app must receive the tenant-context key ID');
  assert.ok(workerBlock.includes('OPSC_TENANT_CONTEXT_KEY_ID'), 'webhook worker must receive the tenant-context key ID');
  assert.equal(migrateBlock.includes('OPSC_TOKEN_FP_KEY'), false, 'migrator must not receive the application token key');
  assert.equal(backupBlock.includes('OPSC_TOKEN_FP_KEY'), false, 'backup service must not receive the application token key');
  assert.equal(migrateBlock.includes('OPSC_TENANT_CONTEXT_HMAC_KEY'), false, 'migrator must not receive the tenant signing key');
  assert.equal(backupBlock.includes('OPSC_TENANT_CONTEXT_HMAC_KEY'), false, 'backup service must not receive the tenant signing key');
  assert.equal(migrateBlock.includes('OPSC_TENANT_CONTEXT_KEY_JSON'), false, 'migrator must not receive the tenant signing key JSON');
  assert.equal(backupBlock.includes('OPSC_TENANT_CONTEXT_KEY_JSON'), false, 'backup service must not receive the tenant signing key JSON');
  assert.equal(workerBlock.includes('opscore_migrator'), false);
  assert.equal(workerBlock.includes('OPSCORE_MIGRATOR_PASSWORD'), false);
  assert.equal(workerBlock.includes('POSTGRES_SUPERUSER_PASSWORD'), false);
  assert.equal(workerBlock.includes('OPSCORE_RUNTIME_PASSWORD'), false, 'worker must not receive runtime password');

  assert.ok(migrateBlock.includes('opscore_migrator'));
  assert.equal(migrateBlock.includes('OPSCORE_RUNTIME_PASSWORD'), false);
  assert.equal(migrateBlock.includes('OPSCORE_WORKER_PASSWORD'), false);
  assert.equal(migrateBlock.includes('POSTGRES_SUPERUSER_PASSWORD'), false);

  assert.ok(backupBlock.includes('OPSC_BACKUP_ENCRYPTION_KEY'), 'maintenance backup service must receive the dedicated archive key');
  assert.equal(backupBlock.includes('POSTGRES_SUPERUSER_PASSWORD'), false);
  assert.equal(backupBlock.includes('OPSCORE_RUNTIME_PASSWORD'), false);
  assert.equal(backupBlock.includes('OPSCORE_MIGRATOR_PASSWORD'), false);
  assert.equal(backupBlock.includes('OPSCORE_WORKER_PASSWORD'), false);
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
  assert.equal((text.match(/OPSC_TOKEN_FP_KEY:\s*\$\{OPSC_TOKEN_FP_KEY:\?/g) || []).length, 2, 'the token fingerprint key must be mandatory for app and webhook worker');
  assert.equal((text.match(/OPSC_TENANT_CONTEXT_HMAC_KEY:\s*\$\{OPSC_TENANT_CONTEXT_HMAC_KEY:\?/g) || []).length, 2, 'the signed tenant-context key must be mandatory for app and webhook worker');
  assert.equal((text.match(/OPSC_TENANT_CONTEXT_KEY_ID:\s*\$\{OPSC_TENANT_CONTEXT_KEY_ID:\?/g) || []).length, 2, 'the signed tenant-context key ID must be mandatory for app and webhook worker');
});
