#!/usr/bin/env node
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');
function git(args) { const r = spawnSync('git', args, { encoding: 'utf8' }); if (r.status !== 0) throw new Error((r.stderr || r.stdout || 'git failed').trim()); return String(r.stdout || '').trim(); }
function sha256(buf) { return crypto.createHash('sha256').update(buf).digest('hex'); }
function main() {
  const root = path.resolve(__dirname, '..'), commit = process.env.GITHUB_SHA || git(['rev-parse', 'HEAD']), head = git(['rev-parse', 'HEAD']);
  const runId = process.env.GITHUB_RUN_ID || '', runAttempt = process.env.GITHUB_RUN_ATTEMPT || '';
  const key = process.env.BUYER_EVIDENCE_HMAC_KEY || '', keyId = process.env.BUYER_EVIDENCE_HMAC_KEY_ID || '';
  if (commit !== head || !/^[a-f0-9]{40}$/.test(commit)) throw new Error('GITHUB_SHA must match checked-out HEAD');
  if (!/^\d+$/.test(runId) || !/^\d+$/.test(runAttempt)) throw new Error('GITHUB_RUN_ID and GITHUB_RUN_ATTEMPT are required');
  if (!key || !keyId) throw new Error('Trusted signing key and key ID are required; refusing unsigned package');
  const outDir = path.resolve(process.argv[2] || path.join(root, 'artifacts', 'buyer-evidence', commit.slice(0, 12)));
  fs.mkdirSync(outDir, { recursive: true });
  const files = [
    'docs/ops/HOSTED_VS_SELF_HOSTED_EVIDENCE.md','docs/ops/INSTALL_OPS_ADMIN_RECOVERY.md',
    'docs/ops/SECURITY_SECRETS_INCIDENT.md','docs/ops/KNOWN_LIMITATIONS_AND_RESIDUAL_RISKS.md',
    'docs/ops/COMPENSATING_CONTROLS_WITHOUT_PROTECTED_BRANCHES.md','docs/ops/BUYER_ACCEPTANCE_CHECKLIST.md',
    'docs/ops/TEAM5_LIVE_PLATFORM_EVIDENCE.json','docs/ops/TEAM5_E2E_VS_CHECKLIST_BOUNDARY.md','docs/BUYER_RESIDUALS.md'
  ];
  const liveSnapshot = process.env.BUYER_EVIDENCE_LIVE_SNAPSHOT, entries = [];
  for (const rel of files) {
    const source = rel === 'docs/ops/TEAM5_LIVE_PLATFORM_EVIDENCE.json' && liveSnapshot ? liveSnapshot : path.join(root, rel);
    let sourceStat;
    try { sourceStat = fs.lstatSync(source); } catch { throw new Error('BUYER_EVIDENCE_REQUIRED_FILE_MISSING:' + rel); }
    if (!sourceStat.isFile() || sourceStat.isSymbolicLink()) throw new Error('BUYER_EVIDENCE_SOURCE_NOT_REGULAR_FILE:' + rel);
    const dest = path.join(outDir, rel.replace(/\//g, '__'));
    fs.copyFileSync(source, dest, fs.constants.COPYFILE_EXCL);
    const buf = fs.readFileSync(dest);
    entries.push({ path: rel, sha256: sha256(buf), bytes: buf.length });
  }
  if (!entries.length) throw new Error('No evidence files found');
  const server = process.env.GITHUB_SERVER_URL || 'https://github.com', repository = process.env.GITHUB_REPOSITORY || 'mosamiryamany-hub/opscore-platform';
  const body = {
    schemaVersion: 'opscore.buyer-evidence-package.v3', commitSha: commit, generatedAt: new Date().toISOString(),
    ci: { runId, runAttempt, runUrl: server + '/' + repository + '/actions/runs/' + runId, workflow: process.env.GITHUB_WORKFLOW || null, shaFromCi: process.env.GITHUB_SHA || commit },
    entries, note: 'Integrity and signature verification do not constitute operational acceptance or legal/commercial clearance.'
  };
  const signing = { alg: 'HMAC-SHA256', keyId };
  const signedBody = { ...body, signature: signing };
  const stable = Buffer.from(JSON.stringify(signedBody) + '\n', 'utf8');
  const manifest = { ...signedBody, packageDigestSha256: sha256(stable), signature: { ...signing, digest: crypto.createHmac('sha256', key).update(stable).digest('hex') } };
  fs.writeFileSync(path.join(outDir, 'MANIFEST.json'), JSON.stringify(manifest, null, 2) + '\n', { mode: 0o600 });
  process.stdout.write(JSON.stringify({ status: 'OK', outDir, commitSha: commit, runId, runAttempt, files: entries.length, packageDigestSha256: manifest.packageDigestSha256, signed: true, keyId }, null, 2) + '\n');
}
if (require.main === module) { try { main(); } catch (e) { process.stderr.write(String(e && e.message || e) + '\n'); process.exit(2); } }
module.exports = { main };
