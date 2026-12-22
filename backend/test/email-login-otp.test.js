'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { codeDigest, normalizeEmail, validEmail, OTP_TTL_MS, OTP_MAX_ATTEMPTS } = require('../src/email-login-otp');

test('email OTP normalizes identity before calculating a keyed digest', () => {
  assert.equal(normalizeEmail('  PERSON@Example.COM '), 'person@example.com');
  assert.equal(codeDigest(' PERSON@example.com ', '012345', 'a'.repeat(32)),
    codeDigest('person@example.com', '012345', 'a'.repeat(32)));
});

test('email OTP digest is keyed and does not expose the six digit code', () => {
  const digest = codeDigest('person@example.com', '012345', 'a'.repeat(32));
  assert.match(digest, /^[a-f0-9]{64}$/);
  assert.notEqual(digest, '012345');
  assert.notEqual(digest, codeDigest('person@example.com', '012345', 'b'.repeat(32)));
});

test('email OTP policy is bounded and email syntax is normalized', () => {
  assert.equal(validEmail(normalizeEmail(' User@Example.com ')), true);
  assert.equal(validEmail(normalizeEmail('not-an-email')), false);
  assert.equal(OTP_TTL_MS, 10 * 60 * 1000);
  assert.equal(OTP_MAX_ATTEMPTS, 5);
});
