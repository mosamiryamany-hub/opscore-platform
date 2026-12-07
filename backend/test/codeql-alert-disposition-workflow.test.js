'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('CodeQL workflow is least-privilege and preserves SARIF without auto-dismissing alerts', () => {
  const workflow = fs.readFileSync(
    path.resolve(__dirname, '../../.github/workflows/codeql.yml'),
    'utf8'
  );

  assert.match(workflow, /push:\n\s+branches: \[main, fix\/codeql-opaque-token-fingerprint-disposition-20261207\]/);
  assert.match(workflow, /pull_request:/);
  assert.match(workflow, /upload: false/);
  assert.match(workflow, /output: codeql-results/);
  assert.match(workflow, /path: codeql-results\/\*\.sarif/);
  assert.match(workflow, /name: codeql-sarif-\$\{\{ matrix\.language \}\}/);

  // Code scanning alert state is global. This workflow must never dismiss
  // findings automatically or request write permission on PR executions.
  assert.doesNotMatch(workflow, /security-events:\s*write/);
  assert.doesNotMatch(workflow, /dismissed_reason|code-scanning\/alerts|PATCH \/repos/);
  assert.doesNotMatch(workflow, /Dismiss reviewed opaque-token fingerprint false positives/);
  assert.match(workflow, /Verify full-main CodeQL suppressions for opaque token fingerprints/);
  assert.match(workflow, /github\.event_name == 'push' && github\.ref == 'refs\/heads\/main'/);
  assert.match(workflow, /result\.suppressions \|\| \[\]/);
  assert.match(workflow, /item\.kind === 'IN_SOURCE'/);
  assert.match(workflow, /target\.length !== 3 \|\| seen\.size !== 3/);
  assert.match(workflow, /codeql\/javascript-queries:AlertSuppression\.ql/);
});

test('all reviewed SHA-256 integrity uses are explicitly scoped as non-password hashes', () => {
  const reviewed = [
    ['../src/2026-intelligence-core.js', "function sha256(value){ return crypto.createHash('sha256')"],
    ['../src/audit.js', "const eventHash = crypto.createHash('sha256')"],
    ['../src/data-lineage.js', "return crypto.createHash('sha256').update(JSON.stringify(stable(value)))"],
    ['../src/signature-chain.js', 'function appendChain(previousHash,payload){'],
    ['../src/sync-atomic-journal.js', "return crypto.createHash('sha256').update(JSON.stringify(canonical(value)))"],
    ['../src/store.js', "const dh = crypto.createHash('sha256').update(canonical)" ]
  ];
  for (const [relativePath, statement] of reviewed) {
    const source = fs.readFileSync(path.resolve(__dirname, relativePath), 'utf8');
    const lines = source.split(/\r?\n/);
    const index = lines.findIndex(line => line.includes(statement));
    assert.ok(index > 0, `expected reviewed integrity hash: ${relativePath}`);
    assert.equal(lines[index - 1].trim(), '// codeql[js/insufficient-password-hash]',
      `suppression must apply only to reviewed integrity hash: ${relativePath}`);
  }
});

test('reviewed opaque-token suppressions remain source-scoped in security.js', () => {
  const src = fs.readFileSync(
    path.resolve(__dirname, '../src/security.js'),
    'utf8'
  );
  const lines = src.split(/\r?\n/);
  const statements = [
    "return TOKEN_FP_PREFIX + crypto.createHmac('sha256'",
    "return crypto.createHash('sha256')",
    "return [hashToken(opaqueToken), legacyTokenFingerprint(opaqueToken)]"
  ];

  for (const statement of statements) {
    const index = lines.findIndex(line => line.includes(statement));
    assert.ok(index > 0, `expected token fingerprint statement: ${statement}`);
    assert.equal(
      lines[index - 1].trim(),
      '// codeql[js/insufficient-password-hash]',
      `suppression must apply only to the next reviewed statement: ${statement}`
    );
  }
});
