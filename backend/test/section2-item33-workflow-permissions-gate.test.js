'use strict';
/** Item 33 — least privilege + SHA pinning across every workflow. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'); const path = require('node:path');
const WF = path.join(__dirname, '..', '..', '.github', 'workflows');
// Lockfile-resolution workflows that legitimately commit the resolved lockfile back.
const WRITE_OK = new Set(['mobile-sdk58-resolution.yml', 'mobile-native-ux-dependency-resolution.yml']);
const OIDC_OK  = new Set(['opscore-secure-release.yml','opscore-final-deployment-binding.yml','vercel-deploy.yml']);
test('item33: permissions declared; write/id-token allowlisted; no prt; actions SHA-pinned', () => {
  const files = fs.readdirSync(WF).filter(f => /\.ya?ml$/.test(f));
  assert.ok(files.length > 30, `expected many workflows, got ${files.length}`);
  const noPerm=[], badWrite=[], badOidc=[], prt=[], unpinned=[];
  for (const f of files) {
    const s = fs.readFileSync(path.join(WF, f), 'utf8');
    if (!/^permissions:/m.test(s)) noPerm.push(f);
    if (/(^|\n)\s*contents:\s*write/m.test(s) && !WRITE_OK.has(f)) badWrite.push(f);
    if (/(^|\n)\s*id-token:\s*write/m.test(s) && !OIDC_OK.has(f)) badOidc.push(f);
    if (/pull_request_target|workflow_run:/.test(s)) prt.push(f);
    for (const m of (s.match(/uses:\s*([^\s#]+)/g) || [])) {
      const t = m.replace(/^uses:\s*/, '').trim();
      if (t.startsWith('./') || t.startsWith('docker://')) continue;
      if (!/^[0-9a-f]{40}$/.test(t.split('@')[1] || '')) unpinned.push(`${f}:${t}`);
    }
  }
  assert.deepEqual(noPerm, [], 'missing permissions');
  assert.deepEqual(badWrite, [], 'unexpected contents: write');
  assert.deepEqual(badOidc, [], 'unexpected id-token: write');
  assert.deepEqual(prt, [], 'pull_request_target/workflow_run');
  assert.deepEqual(unpinned, [], 'actions must be pinned to a full commit SHA');
  console.log(`item33: ${files.length} workflows; ${badWrite.length} bad write, ${badOidc.length} bad oidc, ${prt.length} prt, ${unpinned.length} unpinned`);
});
