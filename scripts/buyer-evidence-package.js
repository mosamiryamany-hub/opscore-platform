#!/usr/bin/env node
'use strict';
/**
 * Items 240–241: buyer evidence package bound to a concrete git commit.
 * Emits a manifest; does not invent CI results.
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

function sha256File(filePath) {
  return crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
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
    'docs/BUYER_RESIDUALS.md'
  ].filter((rel) => fs.existsSync(path.join(root, rel)));

  const entries = [];
  for (const rel of files) {
    const abs = path.join(root, rel);
    const dest = path.join(outDir, rel.replace(/\//g, '__'));
    fs.copyFileSync(abs, dest);
    entries.push({ path: rel, sha256: sha256File(dest), bytes: fs.statSync(dest).size });
  }

  const manifest = {
    schemaVersion: 'opscore.buyer-evidence-package.v1',
    commitSha: commit,
    generatedAt: new Date().toISOString(),
    entries,
    note: 'Package contents are hashed. CI run IDs and production probes must be attached by the operator; this script never fabricates them.'
  };
  const manifestPath = path.join(outDir, 'MANIFEST.json');
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n', { mode: 0o644 });
  process.stdout.write(JSON.stringify({ status: 'OK', outDir, commitSha: commit, files: entries.length, manifestSha256: sha256File(manifestPath) }, null, 2) + '\n');
}

if (require.main === module) {
  try { main(); } catch (e) {
    process.stderr.write(String(e && e.message || e) + '\n');
    process.exit(2);
  }
}

module.exports = { main };
