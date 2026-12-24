'use strict';

// Contract: authentication / notification configuration failures must surface
// with their own stable code (503) instead of collapsing into a generic 400.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const serverSource = fs.readFileSync(path.join(__dirname, '..', 'src', 'server.js'), 'utf8');

const REQUIRED = [
  'TENANT_CONTEXT_SIGNING_KEY_REQUIRED',
  'TENANT_CONTEXT_SIGNING_KEY_INVALID',
  'OTP_DATABASE_REQUIRED',
  'OTP_EMAIL_ADAPTER_REQUIRED',
  'EMAIL_PROVIDER_CREDENTIALS_MISSING',
  'EMAIL_PROVIDER_REJECTED'
];

test('auth configuration failures are mapped to explicit 503 codes, never 400 BAD_REQUEST', () => {
  for (const code of REQUIRED) {
    const re = new RegExp(code + ":\\s*\\[503,\\s*'" + code + "'\\]");
    assert.match(serverSource, re, code + ' must be mapped to [503] in fail()');
  }
});

test('otp/config readiness probes actual authentication tables', () => {
  assert.match(serverSource, /const databaseReady = \(\(\) =>/);
  assert.match(serverSource, /to_regclass\('public\.login_throttle'\)/);
  assert.match(serverSource, /to_regclass\('public\.email_login_otps'\)/);
  assert.match(serverSource, /to_regclass\('public\.email_login_otp_rate'\)/);
  assert.match(serverSource, /OTP_DATABASE_REQUIRED/);
});
