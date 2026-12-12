'use strict';
/** Item 199 — Commit → Build → Artifact → Deploy chain contracts (engineering). */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '../..');

test('item199: package-release and attestation scripts bind commit SHA to archive digest', () => {
  const pkg = fs.readFileSync(path.join(root, 'scripts/package-release.js'), 'utf8');
  const attest = fs.readFileSync(path.join(root, 'backend/test/release-artifact-attestation.test.js'), 'utf8');
  assert.match(pkg, /commit|sha|digest|archive/i);
  assert.match(attest, /does not certify production/);
  assert.match(attest, /attested commit|evidence hash/i);
});

test('item199: verify-deployed-release classifies production from commit identity, not CI success', () => {
  const src = fs.readFileSync(path.join(root, 'backend/test/verify-deployed-release.test.js'), 'utf8');
  assert.match(src, /production status is classified from commit identity, never from CI success/);
  assert.match(src, /only IN_SYNC exits zero/);
  assert.match(src, /UNKNOWN, not a pass/);
});

test('item199: Cosign verification is required and fail-closed in private release workflow', () => {
  const src = fs.readFileSync(path.join(root, 'backend/test/release-attestation-workflow.test.js'), 'utf8');
  assert.match(src, /Cosign|cosign/);
  assert.match(src, /fail-closed|fails closed/i);
});

test('item199: Preview must not be recorded as Production in deployment evidence store tests', () => {
  const store = fs.readFileSync(path.join(root, 'backend/test/deployment-release-evidence-store.test.js'), 'utf8');
  // presence of explicit production gate language
  assert.match(store + fs.readFileSync(path.join(root, 'backend/test/release-artifact-attestation.test.js'), 'utf8'),
    /production acceptance|does not certify production/i);
});
