'use strict';
/**
 * Team 4 — regression guard for the CodeQL `js/insufficient-password-hash` dispositions.
 *
 * All 14 dismissed alerts live on digests that are not credential verifiers: token
 * fingerprints, signature chains, audit/lineage digests and canonical JSON payloads.
 * The only human password path must stay on scrypt. If somebody ever swaps it for a
 * plain SHA-256/HMAC comparison, this test fails before the rule can be dismissed again.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const security = require('../src/security');

const src = fs.readFileSync(path.join(__dirname, '../src/security.js'), 'utf8');

test('password hashing uses scrypt with explicit cost parameters', () => {
  const stored = security.hashPassword('Strong-pass-2026');
  assert.match(stored, /^scrypt\$\d+\$\d+\$\d+\$[A-Za-z0-9_-]+\$[A-Za-z0-9_-]+$/);
  const [, N, r, p] = stored.split('$');
  // CI runs with a reduced cost via OPSC_TEST_SCRYPT_N; the module enforces the
  // production floor itself, asserted below.
  assert.ok(Number(N) >= 16384, `scrypt N must be at least 16384, got ${N}`);
  assert.match(src, /process\.env\.NODE_ENV === 'production' && SCRYPT_N < 131072/,
    'the module must refuse a sub-131072 cost in production');
  assert.equal(Number(r), 8);
  assert.equal(Number(p), 1);
  assert.equal(security.verifyPassword('Strong-pass-2026', stored), true);
  assert.equal(security.verifyPassword('Strong-pass-2027', stored), false);
});

test('the async password path produces the same scrypt format', async () => {
  const stored = await security.hashPasswordAsync('Strong-pass-2026');
  assert.match(stored, /^scrypt\$/);
  assert.equal(security.verifyPassword('Strong-pass-2026', stored), true);
});

test('token fingerprints are keyed HMAC values, not bare hashes', () => {
  const fingerprint = security.hashToken('opaque-session-token-value');
  assert.match(fingerprint, /^hmac1:[a-f0-9]{64}$/);
  // The legacy compare-only path is still recognised but never written for new values.
  assert.match(security.legacyTokenFingerprint('opaque-session-token-value'), /^[a-f0-9]{64}$/);
});

test('no password comparison path falls back to a bare SHA-256 digest', () => {
  // The only createHash('sha256') in this module is the legacy token fingerprint,
  // guarded by the TOKEN_FP comment; anything else would be a regression.
  const sha256Calls = [...src.matchAll(/createHash\('sha256'\)/g)].length;
  assert.equal(sha256Calls, 1, 'exactly one bare SHA-256 use is allowed (legacy token fingerprint)');
  const legacyBlock = src.slice(src.indexOf('function legacyTokenFingerprint'), src.indexOf('function tokenFingerprintCandidates'));
  assert.match(legacyBlock, /Compare-only path/, 'the bare SHA-256 use must stay documented as compare-only');
  assert.doesNotMatch(src, /createHash\('sha256'\)[\s\S]{0,80}password/i, 'a password must never reach a bare SHA-256');
});
