'use strict';
// Disposition guard for CodeQL js/insufficient-password-hash (alerts #18 and #14).
// Both sites digest non-password inputs. This test proves the justification and prevents
// the exact regression that made the earlier suppression ineffective: a blank line
// between the suppression comment and the sink line.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const RULE = 'codeql[js/insufficient-password-hash]';

function assertAdjacent(src, label) {
  const lines = src.split('\n');
  const idx = lines.findIndex((l) => l.includes(RULE));
  assert.ok(idx >= 0, `${label}: suppression comment missing`);
  assert.ok(lines[idx + 1] && lines[idx + 1].trim().length > 0,
    `${label}: blank line between suppression and sink makes it ineffective`);
}

test('security.js: passwords use scrypt, token lookup uses SHA-256 on CSPRNG tokens', () => {
  const src = read('src/security.js');
  assert.match(src, /scryptAsync/, 'password path must use scrypt');
  assert.match(src, /function verifyPassword/, 'verifyPassword must exist');
  assert.match(src, /randomBytes\(32\)/, 'tokens must be 256-bit CSPRNG output');
  assert.match(src, /createHash\('sha256'\)\.update\(token\)/, 'token fingerprint must remain a digest');
  assertAdjacent(src, 'security.js');
});

test('collect-production-recovery-point.js: digest input is a failure reason, not a password', () => {
  const src = read('scripts/collect-production-recovery-point.js');
  assert.match(src, /update\(operationFailure\)/, 'digest input must remain the failure reason');
  assert.ok(!/verifyPassword|hashPassword/.test(src), 'script must not hash passwords');
  assertAdjacent(src, 'collect-production-recovery-point.js');
});
