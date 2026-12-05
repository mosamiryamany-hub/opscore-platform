'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { buildConfig } = require('../scripts/self-hosted-wal-archive-config');

test('WAL archive config requires absolute archive directory', () => {
  assert.throws(() => buildConfig('relative/wal'), /WAL_ARCHIVE_DIR_MUST_BE_ABSOLUTE/);
  assert.throws(() => buildConfig(''), /WAL_ARCHIVE_DIR_REQUIRED/);
});

test('WAL archive config enables archive_mode and replica wal_level', () => {
  const cfg = buildConfig('/var/lib/opscore/wal-archive');
  assert.match(cfg.postgresqlConf, /archive_mode = on/);
  assert.match(cfg.postgresqlConf, /wal_level = replica/);
  assert.match(cfg.postgresqlConf, /archive_command/);
  assert.equal(cfg.schemaVersion, 'opscore.self-hosted.wal-archive.v1');
});

test('CLI verify exits 0 for generated config', () => {
  const script = path.join(__dirname, '../scripts/self-hosted-wal-archive-config.js');
  const r = spawnSync(process.execPath, [script, 'verify', '--archive-dir', '/tmp/opscore-wal'], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /"status":"PASS"/);
});

test('CLI write creates mode-restricted conf file', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'opscore-wal-conf-'));
  const out = path.join(dir, 'wal.conf');
  const script = path.join(__dirname, '../scripts/self-hosted-wal-archive-config.js');
  const r = spawnSync(process.execPath, [script, 'write', '--archive-dir', '/var/lib/opscore/wal', '--out', out], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(fs.existsSync(out), true);
  assert.equal(fs.statSync(out).mode & 0o077, 0);
});
