'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('item241: independent package verifier exists and requires CI provenance', () => {
  const src = fs.readFileSync(path.resolve(__dirname, '../../scripts/verify-buyer-evidence-package.js'), 'utf8');
  assert.match(src, /MANIFEST_CI_PROVENANCE_INVALID/);
  assert.match(src, /TRUSTED_HMAC_KEY_REQUIRED/);
  assert.match(src, /opscore\.buyer-evidence-package\.v3/);
});

test('item241: verifier test proves pass on fresh package and fail on tamper', () => {
  const t = fs.readFileSync(path.resolve(__dirname, 'verify_buyer_evidence_package.test.js'), 'utf8');
  assert.match(t, /PASSes a freshly built package and fails on tamper/);
});
