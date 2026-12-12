'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const repoRoot = path.resolve(__dirname, '../..');
const syncScript = path.join(repoRoot, 'scripts/sync-unified-closure-ledger.js');

test('unified closure ledger Markdown matches canonical JSON statuses and counts', () => {
  const result = spawnSync(process.execPath, [syncScript, '--check'], {
    cwd: repoRoot,
    encoding: 'utf8',
    timeout: 10_000,
  });
  assert.equal(result.error, undefined, result.error?.message);
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
  assert.match(result.stdout, /LEDGER_PARITY_PASS: 242 items/);
});
