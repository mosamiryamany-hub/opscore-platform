'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync, execFileSync } = require('node:child_process');
const ROOT = path.resolve(__dirname, '..', '..');

test('team5 live evidence collector is present and syntax-valid', () => {
  const script = path.join(ROOT, 'scripts/team5-live-platform-evidence.js');
  assert.equal(fs.existsSync(script), true);
  const r = spawnSync(process.execPath, ['--check', script], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
});
test('collector records repository-ruleset authorization gaps instead of hiding or inventing proof', () => {
  const source = fs.readFileSync(path.join(ROOT, 'scripts/team5-live-platform-evidence.js'), 'utf8');
  assert.match(source, /rulesetsHttpStatus/);
  assert.match(source, /ruleSetDetailHttpStatus|rulesetDetailHttpStatus/);
  assert.match(source, /github_ruleset_read_http_/);
});
test('committed live evidence snapshot is explicitly marked historical, not current', () => {
  const p = path.join(ROOT, 'docs/ops/TEAM5_LIVE_PLATFORM_EVIDENCE.json');
  const j = JSON.parse(fs.readFileSync(p, 'utf8'));
  assert.equal(j.snapshotStatus, 'HISTORICAL_STALE_REQUIRES_MAIN_CI_REFRESH');
  assert.equal(j.schemaVersion, 'opscore.team5-live-platform-evidence.v1');
  assert.equal(j.github.protectMain.name, 'protect-main');
  assert.equal(j.github.protectMain.enforcement, 'active');
});
test('item240/241 v3 package builder requires CI provenance and signature', () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'opscore-buyer-v3-'));
  const script = path.join(ROOT, 'scripts/buyer-evidence-package.js');
  const sha = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim();
  const r = spawnSync(process.execPath, [script, out], {
    encoding: 'utf8', cwd: ROOT,
    env: { ...process.env, BUYER_EVIDENCE_HMAC_KEY: 'test-key-not-for-production',
      BUYER_EVIDENCE_HMAC_KEY_ID: 'test', GITHUB_RUN_ID: '12345',
      GITHUB_RUN_ATTEMPT: '1', GITHUB_SHA: sha }
  });
  assert.equal(r.status, 0, r.stderr + r.stdout);
  const body = JSON.parse(r.stdout), manifest = JSON.parse(fs.readFileSync(path.join(out, 'MANIFEST.json'), 'utf8'));
  assert.equal(body.signed, true);
  assert.equal(manifest.schemaVersion, 'opscore.buyer-evidence-package.v3');
  assert.equal(manifest.commitSha, sha);
  assert.equal(manifest.ci.runId, '12345');
  assert.equal(manifest.ci.runAttempt, '1');
  assert.equal(manifest.signature.alg, 'HMAC-SHA256');
  assert.equal(manifest.signature.keyId, 'test');
  assert.match(manifest.signature.digest, /^[a-f0-9]{64}$/);
});
