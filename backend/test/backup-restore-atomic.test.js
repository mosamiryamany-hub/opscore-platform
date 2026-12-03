'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');

test('SQLite backup and restore preserve existing data on failed operations', { timeout: 180000 }, () => {
  const script = path.join(__dirname, '..', 'scripts', 'backup-restore-atomic-selftest.js');
  const result = spawnSync(process.execPath, [script], {
    cwd: path.join(__dirname, '..'),
    env: { ...process.env },
    encoding: 'utf8',
    timeout: 170000
  });
  assert.equal(result.status, 0, result.stderr || result.stdout || 'atomic recovery selftest failed');
  const report = JSON.parse(result.stdout);
  assert.equal(report.status, 'PASS');
  assert.ok(report.checks.length >= 8);
});

test('encrypted PostgreSQL restore failure preserves bounded, redacted container diagnostics', () => {
  const restore = fs.readFileSync(path.join(__dirname, '..', 'scripts', 'verify-encrypted-postgres-backup-restore.js'), 'utf8');
  assert.match(restore, /docker', \['logs', '--tail', '80', container\]/);
  assert.match(restore, /docker', \[/);
  assert.match(restore, /container_state=/);
  assert.match(restore, /code === 'B2_BACKUP_RESTORE_TARGET_NOT_READY'/);
  assert.match(restore, /diagnostics/);
  assert.match(restore, /password=\[REDACTED\]/);
  assert.match(restore, /POSTGRES_PASSWORD\|PGPASSWORD\|AWS_SECRET_ACCESS_KEY\|OPSC_BACKUP_ENCRYPTION_KEY/);
  assert.match(restore, /slice\(-800\)/);
});
