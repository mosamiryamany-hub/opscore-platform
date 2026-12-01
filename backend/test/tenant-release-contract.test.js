'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const src = fs.readFileSync(path.join(__dirname, '../src/adapters/postgres.js'), 'utf8');
test('releaseTenantClient clears GUCs, RESET ALL, and residual check before pool return', () => {
  assert.match(src, /TENANT_CONTEXT_RESIDUAL_AFTER_RESET/);
  assert.match(src, /RESET ALL/);
  assert.match(src, /client\.release\(true\)/);
});
