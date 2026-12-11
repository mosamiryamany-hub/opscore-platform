'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const path = require('node:path');

test('item 40 schema-constraint-review exits 0 with no parseErrors on repo SQL', () => {
  const script = path.join(__dirname, '../scripts/schema-constraint-review.js');
  const r = spawnSync(process.execPath, [script, '--json'], { encoding: 'utf8', cwd: path.join(__dirname, '..') });
  assert.equal(r.status, 0, r.stderr || r.stdout);
  const summary = JSON.parse(r.stdout);
  assert.equal(summary.parseErrors.length, 0, JSON.stringify(summary.parseErrors.slice(0, 5)));
  assert.equal(summary.tablesWithoutPrimaryKey.length, 0);
  assert.equal(summary.ok, true);
  assert.ok(summary.tablesParsed > 0);
  assert.ok(summary.foreignKeyReferences > 0);
});
