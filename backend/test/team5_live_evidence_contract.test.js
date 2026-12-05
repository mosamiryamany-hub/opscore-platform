'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..', '..');

test('team5 live evidence script is present and node-check clean', () => {
  const script = path.join(ROOT, 'scripts/team5-live-platform-evidence.js');
  assert.equal(fs.existsSync(script), true);
  const r = spawnSync(process.execPath, ['--check', script], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
});

test('frozen live evidence JSON when present must declare protect-main checks', () => {
  const p = path.join(ROOT, 'docs/ops/TEAM5_LIVE_PLATFORM_EVIDENCE.json');
  if (!fs.existsSync(p)) {
    assert.ok(true, 'snapshot optional until collector run');
    return;
  }
  const j = JSON.parse(fs.readFileSync(p, 'utf8'));
  assert.equal(j.schemaVersion, 'opscore.team5-live-platform-evidence.v1');
  if (j.github && j.github.ok) {
    assert.equal(j.github.protectMain.name, 'protect-main');
    assert.equal(j.github.protectMain.enforcement, 'active');
    const checks = (j.github.protectMain.requiredChecks || {}).required_status_checks || [];
    const names = checks.map((c) => c.context);
    assert.ok(names.includes('verify'));
    assert.ok(names.includes('vercel-contract-verify'));
    assert.ok(names.includes('isolated-postgres-rls-and-http-acceptance'));
    assert.deepEqual(j.github.protectMain.bypassActors, []);
  }
});

test('item240/241 v2 package includes digest and optional HMAC signature', () => {
  const os = require('node:os');
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'opscore-buyer-v2-'));
  const script = path.join(ROOT, 'scripts/buyer-evidence-package.js');
  const r = spawnSync(process.execPath, [script, out], {
    encoding: 'utf8',
    cwd: ROOT,
    env: { ...process.env, BUYER_EVIDENCE_HMAC_KEY: 'test-key-not-for-production', BUYER_EVIDENCE_HMAC_KEY_ID: 'test' }
  });
  assert.equal(r.status, 0, r.stderr + r.stdout);
  const body = JSON.parse(r.stdout);
  assert.equal(body.signed, true);
  assert.match(body.packageDigestSha256, /^[a-f0-9]{64}$/);
  const manifest = JSON.parse(fs.readFileSync(path.join(out, 'MANIFEST.json'), 'utf8'));
  assert.equal(manifest.schemaVersion, 'opscore.buyer-evidence-package.v2');
  assert.equal(manifest.signature.alg, 'HMAC-SHA256');
  assert.match(manifest.signature.digest, /^[a-f0-9]{64}$/);
});
