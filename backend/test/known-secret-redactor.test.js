'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { redactKnownSecretValues } = require('../src/known-secret-redactor');

test('redacts long secret-like env values from text', () => {
  const env = { OPSC_TENANT_CONTEXT_HMAC_KEY: 'super-secret-hmac-value-123456', PLAIN: 'ok' };
  const out = redactKnownSecretValues('leak super-secret-hmac-value-123456 end', env);
  assert.equal(out.includes('super-secret-hmac-value-123456'), false);
  assert.match(out, /REDACTED_SECRET_VALUE/);
});

test('ignores short values', () => {
  const env = { SECRET: 'short' };
  const out = redactKnownSecretValues('short stays', env);
  assert.equal(out, 'short stays');
});
