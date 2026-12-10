'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..', '..');
const ledger = JSON.parse(fs.readFileSync(
  path.join(root, 'docs/baseline/closure/UNIFIED_CLOSURE_LEDGER_242.json'), 'utf8'
));
const markdown = fs.readFileSync(
  path.join(root, 'docs/baseline/closure/UNIFIED_CLOSURE_LEDGER_242.md'), 'utf8'
);

test('closure ledger counts and Markdown projection match the 242-item register', () => {
  const actual = Object.fromEntries(['CLOSED', 'PARTIAL', 'OPEN', 'BLOCKED'].map(status => [
    status, ledger.items.filter(item => item.status === status).length
  ]));
  assert.deepEqual(actual, ledger.counts);
  assert.equal(ledger.items.length, 242);
  for (const [status, count] of Object.entries(actual)) {
    assert.match(markdown, new RegExp('\\| ' + status + ' \\| ' + count + ' \\|'));
  }
});

test('items 111, 116 and 124 have current-main CI acceptance evidence with no production overclaim', () => {
  const expected = new Set([111, 116, 124]);
  for (const id of expected) {
    const item = ledger.items.find(entry => entry.id === id);
    assert.ok(item, 'missing ledger item ' + id);
    assert.equal(item.status, 'CLOSED');
    assert.match(item.evidence, /64f0d58e0935968a362d03f6ad3438969048343e/);
    assert.match(item.evidence, /48648452757/);
    assert.match(item.evidence, /CI acceptance scope/i);
    assert.match(item.evidence, /not production|no production/i);
  }
});

test('the remaining seven partial items are not silently promoted', () => {
  const actual = ledger.items.filter(item => item.status === 'PARTIAL').map(item => item.id).sort((a,b) => a-b);
  assert.deepEqual(actual, [117, 120, 196, 231, 233, 234, 241]);
});
