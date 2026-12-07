'use strict';
// Disposition guard for CodeQL js/insufficient-password-hash (alerts #18 and #14).
// Proves passwords use scrypt, opaque-token fingerprints use keyed HMAC (not password hashing),
// and recovery evidence digests operate on failure reasons / domain-separated HMAC — never passwords.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

test('security.js: passwords use scrypt; opaque tokens use keyed HMAC fingerprint', () => {
  const src = read('src/security.js');
  assert.match(src, /scryptAsync/, 'password path must use scrypt');
  assert.match(src, /function verifyPassword/, 'verifyPassword must exist');
  assert.match(src, /randomBytes\(32\)/, 'tokens must be 256-bit CSPRNG output');
  assert.match(src, /function hashToken\(/, 'hashToken must exist');
  assert.match(src, /createHmac\('sha256'/, 'token fingerprint must be keyed HMAC, not bare password hash');
  assert.match(src, /TOKEN_FP_PREFIX|hmac1:/, 'token fingerprints must be domain-tagged');
  assert.match(src, /OPSC_TOKEN_FP_KEY/, 'production fingerprint key must come from env');
  // Must not claim human-password hashing via bare SHA-256 of the password variable.
  assert.ok(!/createHash\('sha256'\)\.update\(password\)/.test(src), 'must not SHA-256 human passwords');
});

test('collect-production-recovery-point.js: evidence digests failure reasons, not passwords', () => {
  const src = read('scripts/collect-production-recovery-point.js');
  assert.match(src, /evidenceDigestV1|update\(operationFailure\)/, 'digest must bind the failure reason');
  assert.match(src, /createHmac\('sha256'/, 'evidence digest must be domain-separated HMAC');
  assert.ok(!/verifyPassword|hashPassword/.test(src), 'script must not hash passwords');
});

test('CodeQL password-hash findings are narrowly suppressed only for 256-bit opaque-token fingerprints', () => {
  const src = read('src/security.js');
  const lines = src.split(/\\r?\\n/);
  const statements = [
    "return TOKEN_FP_PREFIX + crypto.createHmac('sha256'",
    "return crypto.createHash('sha256').update(String(opaqueToken))",
    "return [hashToken(opaqueToken), legacyTokenFingerprint(opaqueToken)]"
  ];
  for (const statement of statements) {
    const index = lines.findIndex(line => line.includes(statement));
    assert.ok(index > 0, `expected reviewed opaque-token fingerprint statement: ${statement}`);
    assert.equal(lines[index - 1].trim(), '// codeql[js/insufficient-password-hash]',
      `suppression must apply only to the exact token-fingerprint statement: ${statement}`);
  }
  assert.match(src, /randomBytes\\(32\\)/, 'opaque tokens must remain 256-bit CSPRNG values');
  assert.match(src, /createHmac\\('sha256'/, 'new fingerprints must remain keyed HMAC-SHA-256');
  assert.match(src, /scryptAsync/, 'human passwords must remain scrypt-hashed');
});
