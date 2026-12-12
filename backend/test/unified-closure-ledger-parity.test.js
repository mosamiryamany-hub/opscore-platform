'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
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

  const markdown = fs.readFileSync(path.join(repoRoot, 'docs/baseline/closure/UNIFIED_CLOSURE_LEDGER_242.md'), 'utf8');
  const itemRows = markdown.split(/\r?\n/).filter((line) => /^\|\s*\d+\s*\|\s*\d+\s*\|\s*(CLOSED|PARTIAL|OPEN|BLOCKED)\s*\|/.test(line));
  for (const line of itemRows) {
    let delimiters = 0;
    for (let index = 0; index < line.length; index += 1) {
      if (line[index] !== '|') continue;
      let backslashes = 0;
      for (let previous = index - 1; previous >= 0 && line[previous] === '\\'; previous -= 1) backslashes += 1;
      if (backslashes % 2 === 0) delimiters += 1;
    }
    assert.equal(delimiters, 6, `item row has unescaped table delimiter(s): ${line.slice(0, 120)}`);
  }
  assert.equal(itemRows.length, 242);
});
