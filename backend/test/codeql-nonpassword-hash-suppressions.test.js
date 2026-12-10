'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');

test('non-password operational context and audit-chain digests use exact CodeQL suppressions', () => {
  const cases = [
    ['src/2026-intelligence-core.js', 'value'],
    ['src/signature-chain.js', 'canonical(payload)']
  ];

  for (const [file, expression] of cases) {
    const lines = read(file).split(/\r?\n/);
    const index = lines.findIndex(line => line.trim() === expression);
    assert.ok(index > 1, `expected reviewed digest expression in ${file}`);
    assert.equal(lines[index - 1].trim(), '// codeql[js/insufficient-password-hash]',
      `the query-specific suppression must be immediately before the exact non-password expression in ${file}`);
    assert.equal(lines[index - 2].trim(), '',
      `the suppression directive must be isolated from adjacent code in ${file}`);
  }
});

test('API-key authentication returns identity and authorization context, never the raw key', () => {
  const store = read('src/store.js');
  const start = store.indexOf('  authenticateApiKey(raw) {');
  const end = store.indexOf('\n  consumeRateLimit(', start);
  assert.ok(start >= 0 && end > start, 'authenticateApiKey implementation must exist');
  const body = store.slice(start, end);
  assert.match(body, /tokenFingerprintCandidates\(secret\)/);
  assert.match(body, /return \{\s*userId:/);
  assert.match(body, /organizationId:\s*k\.organization_id/);
  assert.match(body, /apiKeyId:\s*k\.id/);
  assert.doesNotMatch(body, /return \{[\s\S]*?\bsecret\s*:/,
    'the raw API key must never be included in the returned request identity');
});

test('CodeQL workflow loads the JavaScript AlertSuppression query so in-source directives enter SARIF', () => {
  const workflow = read('../.github/workflows/codeql.yml');
  assert.match(workflow, /query_packs:\s*codeql\/javascript-queries:AlertSuppression\.ql/);
  assert.match(workflow, /packs:\s*\$\{\{\s*matrix\.query_packs\s*\}\}/);
});

test('human passwords remain scrypt-hashed', () => {
  const security = read('src/security.js');
  assert.match(security, /scryptAsync/);
  assert.match(security, /function verifyPassword/);
});
