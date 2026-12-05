'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const script = path.join(__dirname, '../../scripts/buyer-evidence-package.js');

test('item240/241: buyer evidence package is bound to HEAD and hashes copied files', () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'opscore-buyer-ev-'));
  const r = spawnSync(process.execPath, [script, out], { encoding: 'utf8', cwd: path.join(__dirname, '../..') });
  assert.equal(r.status, 0, r.stderr + r.stdout);
  const body = JSON.parse(r.stdout);
  assert.equal(body.status, 'OK');
  assert.match(body.commitSha, /^[a-f0-9]{40}$/);
  const manifest = JSON.parse(fs.readFileSync(path.join(out, 'MANIFEST.json'), 'utf8'));
  assert.equal(manifest.commitSha, body.commitSha);
  assert.ok(manifest.entries.length >= 1);
  for (const e of manifest.entries) {
    assert.match(e.sha256, /^[a-f0-9]{64}$/);
  }
});
