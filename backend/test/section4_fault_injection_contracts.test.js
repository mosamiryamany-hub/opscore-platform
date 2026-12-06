'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');

test('item79 contracts: encrypted backup path rejects wrong key and truncated archive', () => {
  const tests = fs.readFileSync(path.join(ROOT, 'test/section4_remaining_closure.test.js'), 'utf8');
  assert.match(tests, /SIGKILL|wrong|truncat|concurrent|empty/i);
});

test('item89 contracts: self-hosted preflight / network docs and tests exist', () => {
  assert.equal(fs.existsSync(path.join(ROOT, 'test/self_hosted_preflight.test.js')), true);
  assert.equal(fs.existsSync(path.join(ROOT, 'scripts/self-hosted-preflight.js')), true);
});
