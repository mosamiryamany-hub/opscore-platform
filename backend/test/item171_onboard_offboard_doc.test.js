'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('item171: onboard/offboard procedure document exists with both phases', () => {
  const p = path.resolve(__dirname, '../../docs/ops/TENANT_ONBOARD_OFFBOARD.md');
  assert.ok(fs.existsSync(p));
  const body = fs.readFileSync(p, 'utf8');
  assert.match(body, /## Onboard/);
  assert.match(body, /## Offboard/);
  assert.match(body, /RLS|invitation|Revoke/i);
});
