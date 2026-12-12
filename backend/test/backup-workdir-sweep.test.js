'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { sweepStaleWorkDirs } = require('../scripts/backup-postgres-encrypted');

function workspace(root, name, ageMs) {
  const dir = path.join(root, name);
  fs.mkdirSync(dir);
  fs.writeFileSync(path.join(dir, '.pgpass'), 'lab:5432:db:role:secret\n', { mode: 0o600 });
  const when = new Date(Date.now() - ageMs);
  fs.utimesSync(dir, when, when);
  return dir;
}

test('sweeps only stale workspaces this user owns', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'opscore-sweep-'));
  try {
    const stale = workspace(root, 'opscore-pg-backup-stale', 2 * 60 * 60 * 1000);
    const fresh = workspace(root, 'opscore-pg-backup-fresh', 5 * 1000);
    const foreign = workspace(root, 'other-tool-work', 3 * 60 * 60 * 1000);
    const removed = await sweepStaleWorkDirs(root, 60 * 60 * 1000);
    assert.deepStrictEqual(removed, ['opscore-pg-backup-stale']);
    assert.strictEqual(fs.existsSync(stale), false);
    assert.strictEqual(fs.existsSync(fresh), true);
    assert.strictEqual(fs.existsSync(foreign), true);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('a workspace in active use is never swept when named as keep', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'opscore-sweep-'));
  try {
    const current = workspace(root, 'opscore-pg-backup-current', 2 * 60 * 60 * 1000);
    const removed = await sweepStaleWorkDirs(root, 0, current);
    assert.deepStrictEqual(removed, []);
    assert.strictEqual(fs.existsSync(current), true);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('a signed symlink is left alone', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'opscore-sweep-'));
  try {
    const target = fs.mkdtempSync(path.join(os.tmpdir(), 'opscore-target-'));
    const link = path.join(root, 'opscore-pg-backup-link');
    fs.symlinkSync(target, link);
    const old = new Date(Date.now() - 3 * 60 * 60 * 1000);
    fs.lutimesSync(link, old, old);
    const removed = await sweepStaleWorkDirs(root, 0);
    assert.deepStrictEqual(removed, []);
    assert.strictEqual(fs.existsSync(target), true);
    fs.rmSync(root, { recursive: true, force: true });
    fs.rmSync(target, { recursive: true, force: true });
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
