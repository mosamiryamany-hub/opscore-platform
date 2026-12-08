'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..', '..');

test('item241: independent verifier PASSes a freshly built package and fails on tamper', () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'opscore-buyer-verify-'));
  const key = 'test-key-not-for-production';
  const build = spawnSync(process.execPath, [path.join(ROOT, 'scripts/buyer-evidence-package.js'), out], {
    encoding: 'utf8',
    cwd: ROOT,
    env: { ...process.env, BUYER_EVIDENCE_HMAC_KEY: key, BUYER_EVIDENCE_HMAC_KEY_ID: 'test' }
  });
  assert.equal(build.status, 0, build.stderr + build.stdout);
  const ok = spawnSync(process.execPath, [path.join(ROOT, 'scripts/verify-buyer-evidence-package.js'), out], {
    encoding: 'utf8',
    cwd: ROOT,
    env: { ...process.env, BUYER_EVIDENCE_HMAC_KEY: key, BUYER_EVIDENCE_HMAC_KEY_ID: 'test' }
  });
  assert.equal(ok.status, 0, ok.stderr + ok.stdout);
  const result = JSON.parse(ok.stdout);
  assert.equal(result.status, 'PASS');
  assert.equal(result.hmacVerified, true);

  // Tamper one file
  const files = fs.readdirSync(out).filter((f) => f !== 'MANIFEST.json');
  assert.ok(files.length);
  fs.appendFileSync(path.join(out, files[0]), '\n');
  const bad = spawnSync(process.execPath, [path.join(ROOT, 'scripts/verify-buyer-evidence-package.js'), out], {
    encoding: 'utf8',
    cwd: ROOT,
    env: { ...process.env, BUYER_EVIDENCE_HMAC_KEY: key, BUYER_EVIDENCE_HMAC_KEY_ID: 'test' }
  });
  assert.notEqual(bad.status, 0);
  assert.equal(JSON.parse(bad.stdout).status, 'FAIL');
});
