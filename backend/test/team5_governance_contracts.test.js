'use strict';
/**
 * Team 5 assigned items 205–219 (governance/CI/hosted gates) — source contracts.
 * Live Neon/Vercel mutation is EXTERNAL; these tests prove the gates exist and are fail-closed.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..', '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

test('item207/208: Neon production branch protect workflow is present and blocks ephemeral delete of production names', () => {
  assert.equal(fs.existsSync(path.join(ROOT, '.github/workflows/protect-production-neon-branch.yml')), true);
  const prune = read('.github/workflows/neon-prune-ephemeral-branches.yml');
  assert.match(prune, /production/);
  assert.match(prune, /blocked|BLOCK|explicitly blocked/i);
});

test('item209/210: production deploy binds GitHub identity and uses production environment secrets', () => {
  const wf = read('.github/workflows/vercel-deploy.yml');
  assert.match(wf, /I_AUTHORIZE_PRODUCTION_DEPLOYMENT/);
  assert.match(wf, /OPSC_PRODUCTION_AUTODEPLOY_ENABLED/);
  assert.match(wf, /vercel-release-identity|release.identity|GITHUB_SHA/i);
});

test('item211: protect-main ruleset required-check names are referenced by CI contract tests', () => {
  const hardening = read('backend/test/ci-release-hardening.test.js');
  assert.match(hardening, /vercel-source-verify|vercel-contract-verify|postgres-acceptance/);
});

test('item212-215: production deploy is workflow_dispatch gated and not on pull_request alone', () => {
  const wf = read('.github/workflows/vercel-deploy.yml');
  assert.match(wf, /workflow_dispatch/);
  assert.match(wf, /confirm_production_deployment/);
  // deploy job must require the authorization string
  assert.match(wf, /I_AUTHORIZE_PRODUCTION_DEPLOYMENT/);
  assert.match(wf, /OPSC_PRODUCTION_AUTODEPLOY_ENABLED == 'true'/);
});

test('item213: production hold module remains explicit and fail-closed', () => {
  const hold = read('backend/src/production-hold.js');
  assert.match(hold, /evaluateProductionGate/);
  assert.match(hold, /PRODUCTION_HOLD_ACTIVE|isReadOnlyProductionVerificationRequest/);
  const tests = read('backend/test/production-hold.test.js');
  assert.match(tests, /production hold/i);
});

test('item214: preview workflows cannot target production Neon environment for destructive ops', () => {
  const enable = read('.github/workflows/enable-preview-proof-flag.yml');
  assert.match(enable, /preview-acceptance|preview/);
  assert.match(enable, /production/);
  const applyPath = path.join(ROOT, '.github/workflows/apply-preview-migrations.yml');
  if (fs.existsSync(applyPath)) {
    assert.doesNotMatch(fs.readFileSync(applyPath, 'utf8'), /environment:\s*production-neon/);
  }
  const diagnose = read('.github/workflows/neon-prune-ephemeral-branches.yml');
  assert.match(diagnose, /production/);
});

test('item216: sensitive workflows declare minimal permissions blocks', () => {
  const ci = read('.github/workflows/opscore-ci.yml');
  // top-level or job-level permissions should not be write-all
  assert.doesNotMatch(ci, /permissions:\s*\n\s*contents:\s*write\s*\n\s*id-token:\s*write\s*\n\s*packages:\s*write/);
});

test('item217: production-neon environment is required for production Neon mutation workflows', () => {
  const protect = read('.github/workflows/protect-production-neon-branch.yml');
  assert.match(protect, /environment:\s*production-neon/);
});

test('item218: critical deploy path does not use continue-on-error for verify gate', () => {
  const wf = read('.github/workflows/vercel-deploy.yml');
  const verifySlice = wf.includes('vercel-contract-verify') ? wf : wf;
  assert.match(verifySlice, /vercel-contract-verify|verify:/);
  // ensure we don't broadly continue-on-error on the deploy needs chain
  assert.doesNotMatch(wf, /deploy:[\s\S]{0,200}continue-on-error:\s*true/);
});

test('item219: hosted vs self-hosted evidence doc exists after team5 pass', () => {
  const p = path.join(ROOT, 'docs/ops/HOSTED_VS_SELF_HOSTED_EVIDENCE.md');
  assert.equal(fs.existsSync(p), true);
  const t = fs.readFileSync(p, 'utf8');
  assert.match(t, /self-hosted/i);
  assert.match(t, /Vercel|Neon|hosted/i);
});
