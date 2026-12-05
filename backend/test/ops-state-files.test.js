'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const state = require('../scripts/ops-state');

function tempFile(name) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'opscore-ops-state-'));
  return path.join(dir, name);
}

test('backup success records the instant the backup completed', () => {
  const file = tempFile('backup.json');
  const written = state.recordBackupSuccess(file, { durationMs: 1200, bytes: 4096, artifact: 'opscore.bundle' }, 1000);
  assert.equal(written.lastSuccessAt, 1000);
  assert.equal(written.lastStatus, 'success');
  assert.equal(written.lastBytes, 4096);
  assert.equal(written.lastArtifact, 'opscore.bundle');
  assert.equal(JSON.parse(fs.readFileSync(file, 'utf8')).lastSuccessAt, 1000);
});

test('a failed run keeps the last success and increments the failure counter', () => {
  const file = tempFile('backup.json');
  state.recordBackupSuccess(file, { bytes: 10 }, 1000);
  state.recordBackupFailure(file, { code: 'PG_DUMP_FAILED' }, 2000);
  const after = state.recordBackupFailure(file, { code: 'PG_DUMP_FAILED' }, 3000);
  assert.equal(after.lastSuccessAt, 1000);
  assert.equal(after.failuresTotal, 2);
  assert.equal(after.lastFailureCode, 'PG_DUMP_FAILED');
  assert.equal(after.lastStatus, 'failed');
});

test('writers merge instead of overwriting another writer facts', () => {
  const file = tempFile('shared.json');
  state.recordBackupSuccess(file, { bytes: 99 }, 500);
  state.recordHeartbeat(file, { worker: 'postgres-webhook-worker', delivered: true }, 900);
  const merged = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert.equal(merged.lastSuccessAt, 500);
  assert.equal(merged.lastHeartbeatAt, 900);
  assert.equal(merged.worker, 'postgres-webhook-worker');
  assert.equal(merged.heartbeatsTotal, 1);
});

test('heartbeat counts successive beats and refreshes the timestamp', () => {
  const file = tempFile('heartbeat.json');
  state.recordHeartbeat(file, { worker: 'w' }, 100);
  const second = state.recordHeartbeat(file, { worker: 'w' }, 200);
  assert.equal(second.heartbeatsTotal, 2);
  assert.equal(second.lastHeartbeatAt, 200);
});

test('verification failure is recorded as an explicit zero', () => {
  const file = tempFile('verify.json');
  const written = state.recordBackupVerification(file, { ok: false }, 700);
  assert.equal(written.lastVerificationSuccess, false);
  assert.equal(written.lastVerificationAt, 700);
});

test('a corrupt state file is replaced, not merged into garbage', () => {
  const file = tempFile('corrupt.json');
  fs.writeFileSync(file, 'not json');
  const written = state.recordBackupSuccess(file, { bytes: 1 }, 42);
  assert.equal(written.lastSuccessAt, 42);
  assert.equal(JSON.parse(fs.readFileSync(file, 'utf8')).lastSuccessAt, 42);
});

test('no file configured means no write and no crash', () => {
  assert.equal(state.writeState('', { lastSuccessAt: 1 }), null);
  assert.equal(state.recordBackupSuccess(undefined, {}, 1), null);
});

test('state files are written with owner-only permissions', () => {
  const file = tempFile('perms.json');
  state.recordBackupSuccess(file, {}, 10);
  assert.equal(fs.statSync(file).mode & 0o777, 0o600);
});

test('the CLI parses flags', () => {
  assert.deepEqual(state.parseArgs(['--file', '/tmp/a.json', '--bytes', '12', '--flag']), { file: '/tmp/a.json', bytes: '12', flag: 'true' });
});
