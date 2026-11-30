'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const src = fs.readFileSync(path.join(__dirname, '../src/pg-database.js'), 'utf8');

test('withTenant requires a principal argument in the signature', () => {
  assert.match(src, /async withTenant\(organizationId, fn, principal = \{\}\)/);
});

test('withTransaction refuses naked pool connections without signed context', () => {
  assert.match(src, /TENANT_SIGNED_CONTEXT_REQUIRED/);
  assert.equal(src.includes('const c = await this.pool.connect();'), false,
    'naked pool.connect for tenant transactions must not return');
});
