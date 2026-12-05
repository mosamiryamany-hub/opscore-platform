#!/usr/bin/env node
'use strict';
/**
 * Items 240–241: buyer evidence package bound to commit + optional CI run + digests.
 * Does not invent CI conclusions. Signature is HMAC-SHA256 over MANIFEST canonical bytes when BUYER_EVIDENCE_HMAC_KEY is set.
 */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');

function git(args) {
  const r = spawnSync('git', args, { encoding: 'utf8' });
  if (r.status !== 0) throw new Error((r.stderr || r.stdout || 'git failed').trim());
  return String(r.stdout || '').trim();
}

function sha256Buf(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function sha256File(filePath) {
  return sha256Buf(fs.readFileSync(filePath));
}

function main() {
  const root = path.resolve(__dirname, '..');
  const commit = process.env.BUYER_EVIDENCE_COMMIT || git(['rev-parse', 'HEAD']);
  const outDir = process.argv[2] || path.join(root, 'artifacts', 'buyer-evidence', commit.slice(0, 12));
  fs.mkdirSync(outDir, { recursive: true });

  const files = [
    'docs/ops/HOSTED_VS_SELF_HOSTED_EVIDENCE.md',
    'docs/ops/INSTALL_OPS_ADMIN_RECOVERY.md',
    'docs/ops/SECURITY_SECRETS_INCIDENT.md',
    'docs/ops/KNOWN_LIMITATIONS_AND_RESIDUAL_RISKS.md',
    'docs/ops/COMPENSATING_CONTROLS_WITHOUT_PROTECTED_BRANCHES.md',
    'docs/ops/BUYER_ACCEPTANCE_CHECKLIST.md',
    'docs/ops/TEAM5_LIVE_PLATFORM_EVIDENCE.json',
    'docs/ops/TEAM5_E2E_VS_CHECKLIST_BOUNDARY.md',
    'docs/BUYER_RESIDUALS.md'
  ].filter((rel) => fs.existsSync(path.join(root, rel)));

  const entries = [];
  for (const rel of files) {
    const abs = path.join(root, rel);
    const dest = path.join(outDir, rel.replace(/\//g, '__'));
    fs.copyFileSync(abs, dest);
    const buf = fs.readFileSync(dest);
    entries.push({ path: rel, sha256: sha256Buf(buf), bytes: buf.length });
  }

  const runId = process.env.GITHUB_RUN_ID || null;
  const runAttempt = process.env.GITHUB_RUN_ATTEMPT || null;
  const serverUrl = process.env.GITHUB_SERVER_URL || 'https://github.com';
  const repository = process.env.GITHUB_REPOSITORY || 'mosamiryamany-hub/opscore-platform';
  const runUrl = runId ? `${serverUrl}/${repository}/actions/runs/${runId}` : null;

  const manifestBody = {
    schemaVersion: 'opscore.buyer-evidence-package.v2',
    commitSha: commit,
    generatedAt: new Date().toISOString(),
    ci: {
      runId,
      runAttempt,
      runUrl,
      workflow: process.env.GITHUB_WORKFLOW || null,
      shaFromCi: process.env.GITHUB_SHA || null
    },
    entries,
    note: 'CI conclusions and production probe transcripts must be attached by the operator. This script never fabricates pass/fail outcomes.'
  };

  const canonical = Buffer.from(JSON.stringify(manifestBody, Object.keys(manifestBody).sort(), 2) + '\n', 'utf8');
  // Stable stringify for signature: use deterministic JSON of body without signature field
  const stable = Buffer.from(JSON.stringify(manifestBody) + '\n', 'utf8');
  const manifestDigest = sha256Buf(stable);

  let signature = null;
  const key = process.env.BUYER_EVIDENCE_HMAC_KEY || '';
  if (key) {
    signature = {
      alg: 'HMAC-SHA256',
      keyId: process.env.BUYER_EVIDENCE_HMAC_KEY_ID || 'local',
      digest: crypto.createHmac('sha256', key).update(stable).digest('hex')
    };
  }

  const manifest = { ...manifestBody, packageDigestSha256: manifestDigest, signature };
  const manifestPath = path.join(outDir, 'MANIFEST.json');
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n', { mode: 0o644 });

  // Optional verify path: re-hash on disk
  const onDisk = sha256File(manifestPath);
  process.stdout.write(JSON.stringify({
    status: 'OK',
    outDir,
    commitSha: commit,
    files: entries.length,
    packageDigestSha256: manifestDigest,
    manifestFileSha256: onDisk,
    runUrl,
    signed: Boolean(signature)
  }, null, 2) + '\n');
}

if (require.main === module) {
  try { main(); } catch (e) {
    process.stderr.write(String(e && e.message || e) + '\n');
    process.exit(2);
  }
}
module.exports = { main };
