'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const script = path.join(__dirname, '../scripts/self-hosted-preflight.js');

function writeEnv(dir, lines) {
  const f = path.join(dir, '.env.self-hosted');
  fs.writeFileSync(f, lines.join('\n') + '\n', { mode: 0o600 });
  return f;
}

test('preflight fails closed without role secrets or TLS', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'opscore-preflight-'));
  const env = writeEnv(dir, ['POSTGRES_DB=opscore']);
  const r = spawnSync(process.execPath, [script, env, path.join(dir, 'missing-secrets')], { encoding: 'utf8' });
  assert.notEqual(r.status, 0);
  assert.match(r.stdout + r.stderr, /FAIL|WEAK_OR_MISSING|TLS_MATERIAL/);
});

test('preflight rejects hosted control-plane tokens in self-hosted env', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'opscore-preflight-h-'));
  const secrets = path.join(dir, 'secrets');
  fs.mkdirSync(secrets);
  for (const f of ['postgres-ca.crt', 'postgres-server.crt', 'postgres-server.key']) {
    fs.writeFileSync(path.join(secrets, f), 'x'.repeat(64));
  }
  const env = writeEnv(dir, [
    'POSTGRES_SUPERUSER_PASSWORD=aaaaaaaaaaaaaaaa',
    'OPSCORE_RUNTIME_PASSWORD=bbbbbbbbbbbbbbbb',
    'OPSCORE_MIGRATOR_PASSWORD=cccccccccccccccc',
    'OPSCORE_WORKER_PASSWORD=dddddddddddddddd',
    'VERCEL_TOKEN=should-not-be-here-self-hosted',
    'OPSC_MIGRATION_TARGET_CLASS=self-hosted'
  ]);
  const r = spawnSync(process.execPath, [script, env, secrets], { encoding: 'utf8' });
  assert.notEqual(r.status, 0);
  assert.match(r.stdout, /HOSTED_CONTROL_PLANE_SECRET_PRESENT:VERCEL_TOKEN/);
});

test('preflight passes with distinct secrets and TLS material', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'opscore-preflight-ok-'));
  const secrets = path.join(dir, 'secrets');
  fs.mkdirSync(secrets);
  for (const f of ['postgres-ca.crt', 'postgres-server.crt', 'postgres-server.key']) {
    fs.writeFileSync(path.join(secrets, f), 'x'.repeat(64));
  }
  const env = writeEnv(dir, [
    'POSTGRES_SUPERUSER_PASSWORD=aaaaaaaaaaaaaaaa',
    'OPSCORE_RUNTIME_PASSWORD=bbbbbbbbbbbbbbbb',
    'OPSCORE_MIGRATOR_PASSWORD=cccccccccccccccc',
    'OPSCORE_WORKER_PASSWORD=dddddddddddddddd',
    'OPSC_MIGRATION_TARGET_CLASS=self-hosted'
  ]);
  const r = spawnSync(process.execPath, [script, env, secrets], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr + r.stdout);
  assert.match(r.stdout, /"status": "PASS"/);
});
