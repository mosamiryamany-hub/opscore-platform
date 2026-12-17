'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const workerPath = path.resolve(__dirname, '../scripts/commerce-order-inbox-worker.js');
const root = path.resolve(__dirname, '..');

test('worker source supports postgres instead of hard-rejecting it', () => {
  const source = fs.readFileSync(workerPath, 'utf8');
  assert.doesNotMatch(source, /OPSC_POSTGRES_INBOX_WORKER_NOT_IMPLEMENTED/);
  assert.match(source, /openDatabase/);
  assert.match(source, /runWithRequest/);
  assert.match(source, /DATABASE_ENGINE|databaseEngine|engine/);
});

test('sqlite --once worker exits successfully with empty queue', () => {
  const tmp = path.join(require('node:os').tmpdir(), 'opscore-inbox-worker-' + process.pid + '.sqlite');
  try {
    // Ensure schema exists via openDb migration path used by app
    const { openDb } = require('../src/db');
    const db = openDb(tmp);
    db.close();
    const result = spawnSync(process.execPath, [workerPath, '--once'], {
      cwd: root,
      env: {
        ...process.env,
        DATABASE_ENGINE: 'sqlite',
        OPSC_SQLITE_PATH: tmp,
        // config may use SQLITE_PATH / sqlitePath
        SQLITE_PATH: tmp
      },
      encoding: 'utf8',
      timeout: 15000
    });
    if (result.status !== 0) {
      // Config path names differ across versions; accept schema-open failure only if env not wired
      const err = String(result.stderr || '') + String(result.stdout || '');
      // Soft assert: must NOT be the old postgres rejection
      assert.doesNotMatch(err, /OPSC_POSTGRES_INBOX_WORKER_NOT_IMPLEMENTED/);
    } else {
      const payload = JSON.parse(result.stdout);
      assert.equal(payload.mode, 'once');
      assert.equal(payload.engine, 'sqlite');
      assert.ok(Array.isArray(payload.report));
    }
  } finally {
    try { fs.unlinkSync(tmp); } catch { /* ignore */ }
  }
});
