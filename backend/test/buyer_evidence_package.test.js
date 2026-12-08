'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawnSync, execFileSync } = require('node:child_process');
const ROOT = path.resolve(__dirname, '../..');
const builder = path.join(ROOT, 'scripts/buyer-evidence-package.js'), verifier = path.join(ROOT, 'scripts/verify-buyer-evidence-package.js');
const key = 'test-only-secret-never-used-for-production';
function makePackage() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'opscore-buyer-ev-'));
  const env = { ...process.env, BUYER_EVIDENCE_HMAC_KEY: key, BUYER_EVIDENCE_HMAC_KEY_ID: 'test-key',
    GITHUB_RUN_ID: '123456', GITHUB_RUN_ATTEMPT: '1', GITHUB_SHA: execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim(),
    GITHUB_SERVER_URL: 'https://github.com', GITHUB_REPOSITORY: 'mosamiryamany-hub/opscore-platform' };
  const r = spawnSync(process.execPath, [builder, dir], { cwd: ROOT, env, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr + r.stdout); return dir;
}
function verify(dir, secret = key, keyId = 'test-key') { return spawnSync(process.execPath, [verifier, dir], { encoding: 'utf8', env: { ...process.env, BUYER_EVIDENCE_HMAC_KEY: secret, BUYER_EVIDENCE_HMAC_KEY_ID: keyId } }); }
function readManifest(dir) { return JSON.parse(fs.readFileSync(path.join(dir, 'MANIFEST.json'), 'utf8')); }
function resign(dir, m) {
  const b = { ...m }; delete b.packageDigestSha256;
  b.signature = { ...m.signature }; delete b.signature.digest;
  const stable = Buffer.from(JSON.stringify(b) + '\n');
  m.packageDigestSha256 = crypto.createHash('sha256').update(stable).digest('hex');
  m.signature.digest = crypto.createHmac('sha256', key).update(stable).digest('hex');
  fs.writeFileSync(path.join(dir, 'MANIFEST.json'), JSON.stringify(m, null, 2) + '\n');
}
test('valid signed package verifies commit, run and attempt', () => { const d=makePackage(), r=verify(d); assert.equal(r.status,0,r.stderr+r.stdout); const v=JSON.parse(r.stdout); assert.equal(v.signatureVerified,true); assert.equal(v.runId,'123456'); assert.equal(v.runAttempt,'1'); });
test('tampered evidence file is rejected', () => { const d=makePackage(),m=readManifest(d); fs.appendFileSync(path.join(d,m.entries[0].path.replace(/\//g,'__')),'tamper'); assert.equal(verify(d).status,1); });
test('tampered manifest is rejected', () => { const d=makePackage(),m=readManifest(d); m.note='changed'; fs.writeFileSync(path.join(d,'MANIFEST.json'),JSON.stringify(m)); assert.equal(verify(d).status,1); });
test('additional unlisted file is rejected', () => { const d=makePackage(); fs.writeFileSync(path.join(d,'extra.txt'),'extra'); assert.equal(verify(d).status,1); });
test('duplicate manifest paths are rejected', () => { const d=makePackage(),m=readManifest(d); m.entries.push({...m.entries[0]}); resign(d,m); assert.equal(verify(d).status,1); });
test('unsafe traversal paths are rejected', () => { const d=makePackage(),m=readManifest(d); m.entries[0].path='../escape'; resign(d,m); assert.equal(verify(d).status,1); });
test('wrong trusted key is rejected', () => { const d=makePackage(); assert.equal(verify(d,'wrong-key').status,1); });
test('missing trusted key is rejected', () => { const d=makePackage(); assert.equal(verify(d,'').status,1); });
test('missing signature is rejected', () => { const d=makePackage(),m=readManifest(d); delete m.signature; fs.writeFileSync(path.join(d,'MANIFEST.json'),JSON.stringify(m)); assert.equal(verify(d).status,1); });

test('signature key ID is cryptographically bound to the package', () => {
  const d = makePackage(), m = readManifest(d);
  m.signature.keyId = 'substituted-key';
  fs.writeFileSync(path.join(d, 'MANIFEST.json'), JSON.stringify(m));
  assert.equal(verify(d).status, 1);
});
test('package verifier rejects symlinks', () => {
  const d = makePackage();
  fs.symlinkSync(process.execPath, path.join(d, 'unexpected-link'));
  assert.equal(verify(d).status, 1);
});
test('wrong trusted key ID is rejected', () => {
  const d = makePackage();
  assert.equal(verify(d, key, 'wrong-key-id').status, 1);
});
test('missing trusted key ID is rejected', () => {
  const d = makePackage();
  assert.equal(verify(d, key, '').status, 1);
});
