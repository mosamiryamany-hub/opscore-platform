'use strict';

// Section 4 item 58 — directory custody contract (ensureBackupDir):
// create-on-demand at 0700, fail closed on symlink, fail closed on
// foreign ownership, and re-verify after chmod tightening.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ensureBackupDir } = require('../scripts/backup-postgres-encrypted');

test('item 58 — missing directory is created with mode 0700 and re-verified', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'opscore-dirc-'));
  try {
    const target = path.join(dir, 'backups');
    const result = await ensureBackupDir(target);
    assert.equal(result.mode, '700');
    assert.equal(fs.statSync(target).isDirectory(), true);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('item 58 — symlinked output directory fails closed as BACKUP_OUTPUT_DIR_INVALID', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'opscore-dirc-'));
  try {
    const real = path.join(dir, 'real');
    fs.mkdirSync(real);
    const link = path.join(dir, 'link');
    fs.symlinkSync(real, link);
    await assert.rejects(() => ensureBackupDir(link), /BACKUP_OUTPUT_DIR_INVALID/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('item 58 — permissive directory is tightened to 0700, never left loose', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'opscore-dirc-'));
  try {
    const loose = path.join(dir, 'loose');
    fs.mkdirSync(loose, { mode: 0o755 });
    const result = await ensureBackupDir(loose);
    assert.equal(result.mode, '700');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
