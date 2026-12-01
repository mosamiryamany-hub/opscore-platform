'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const adapterSrc = fs.readFileSync(
  path.join(__dirname, '../src/adapters/postgres.js'),
  'utf8'
);

test('releaseTenantClient clears signed tenant GUCs before RESET ALL', () => {
  assert.match(adapterSrc, /async function releaseTenantClient/);
  assert.match(adapterSrc, /app\.signed_context_payload/);
  assert.match(adapterSrc, /app\.organization_id/);
  assert.match(adapterSrc, /RESET ALL/);
  const clearIdx = adapterSrc.indexOf("set_config('app.signed_context_payload','',false)");
  const resetIdx = adapterSrc.indexOf("await client.query('RESET ALL')");
  assert.ok(clearIdx > 0 && resetIdx > clearIdx, 'GUC clear must precede RESET ALL');
});

test('acquireTenantClient still requires signed field session principal', () => {
  assert.match(adapterSrc, /SIGNED_FIELD_SESSION_PRINCIPAL_REQUIRED/);
  assert.match(adapterSrc, /createSignedRlsSessionContext/);
});

test('failed session cleanup destroys the pooled connection', () => {
  assert.match(adapterSrc, /client\.release\(true\)/);
});
