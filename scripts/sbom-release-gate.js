#!/usr/bin/env node
'use strict';
/**
 * Canonical SBOM release gate. One contract for every workflow.
 * generate -> byte-compare with committed -> verify -> generate inventory ->
 * byte-compare with committed -> verify. Writes nothing into the checkout.
 * Fail closed: any mismatch exits non-zero.
 */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { repoRoot } = require('./lib/sbom-determinism');
const { inventoryBytesEqualIgnoringSourceCommit } = require('./lib/sbom-inventory-reproducibility');

const root = repoRoot();
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'backend', 'package.json'), 'utf8'));
const sbomRelative = `docs/sbom/opscore-v${pkg.version}.cyclonedx.json`;
const inventoryRelative = 'docs/commercial/THIRD_PARTY_LICENSE_INVENTORY_2026-11-24.json';

let fail = 0;
function check(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) fail++;
}
function run(script, env) {
  return execFileSync(process.execPath, [path.join(root, 'scripts', script)], {
    cwd: root,
    env: { ...process.env, ...env },
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe']
  });
}
function read(p) {
  try { return fs.readFileSync(p); } catch { return null; }
}

const tmpA = fs.mkdtempSync(path.join(os.tmpdir(), 'opsc-sbom-a-'));
const tmpB = fs.mkdtempSync(path.join(os.tmpdir(), 'opsc-sbom-b-'));

try {
  run('generate-sbom.js', { OPSC_SBOM_OUT_DIR: tmpA });
  run('generate-sbom.js', { OPSC_SBOM_OUT_DIR: tmpB });
  const a = read(path.join(tmpA, path.basename(sbomRelative)));
  const b = read(path.join(tmpB, path.basename(sbomRelative)));
  const committed = read(path.join(root, sbomRelative));
  check('SBOM generation is deterministic', Boolean(a) && Boolean(b) && a.equals(b),
    a && b ? `${a.toString('hex', 0, 4)}…${a.length}B vs ${b.toString('hex', 0, 4)}…${b.length}B` : 'generation failed');
  const sameSbom = Boolean(a) && Boolean(committed) && a.equals(committed);
  let diffDetail = `committed=${committed ? committed.length : 0}B regenerated=${a ? a.length : 0}B`;
  if (a && committed && !sameSbom) {
    const limit = Math.min(a.length, committed.length);
    let offset = 0;
    while (offset < limit && a[offset] === committed[offset]) offset++;
    const from = Math.max(0, offset - 48);
    const to = Math.min(limit, offset + 96);
    const sha = require('node:crypto');
    diffDetail += `; firstDiff=${offset}; committedSha256=${sha.createHash('sha256').update(committed).digest('hex')}; regeneratedSha256=${sha.createHash('sha256').update(a).digest('hex')}; committedContext=${JSON.stringify(committed.subarray(from, to).toString('utf8'))}; regeneratedContext=${JSON.stringify(a.subarray(from, to).toString('utf8'))}`;
  }
  check('committed SBOM equals regenerated SBOM', sameSbom, diffDetail);
  if (fail) throw new Error('SBOM_BYTES_NOT_REPRODUCIBLE');

  run('verify-sbom.js', {});
  check('verify-sbom (pre-bind) passed', true);

  run('generate-third-party-license-inventory.js', { OPSC_INVENTORY_OUT: path.join(tmpA, 'inv.json') });
  const invA = read(path.join(tmpA, 'inv.json'));
  const invCommitted = read(path.join(root, inventoryRelative));
  const inventoryMatches = Boolean(invA) && Boolean(invCommitted) &&
    inventoryBytesEqualIgnoringSourceCommit(invCommitted, invA);
  check('committed license inventory equals regenerated inventory (source.commit normalized)',
    inventoryMatches,
    `committed=${invCommitted ? invCommitted.length : 0}B regenerated=${invA ? invA.length : 0}B; only source.commit is excluded from byte comparison`);
  if (fail) throw new Error('INVENTORY_NOT_REPRODUCIBLE');

  const inv = JSON.parse(invCommitted.toString('utf8'));
  check('license inventory binds to the exact committed SBOM blob',
    inv.source?.gitBlobSha === inv.source?.committedSbomBlobSha &&
      inv.source?.gitBlobSha === inv.source?.workingTreeBlobSha &&
      inv.source?.uncommittedSbom === false &&
      Boolean(inv.source?.gitBlobSha),
    String(inv.source?.gitBlobSha || 'missing'));
  check('inventory status is inventory-only', inv.status === 'INVENTORY_ONLY_NOT_LEGAL_CLEARANCE', inv.status);

  run('verify-sbom.js', {});
  check('verify-sbom (post-bind) passed', true);
} catch (error) {
  console.error('--- verify-sbom output ---');
  console.error(String(error.stdout || ''));
  console.error(String(error.stderr || ''));
  console.error('--- end verify-sbom output ---');
  if (!fail) check('gate completed without exception', false, String(error.message || error));
  else console.log(`FAIL gate aborted — ${String(error.message || error)}`);
  fail = fail || 1;
} finally {
  fs.rmSync(tmpA, { recursive: true, force: true });
  fs.rmSync(tmpB, { recursive: true, force: true });
}

console.log(fail ? 'SBOM_RELEASE_GATE_RESULT=FAIL' : 'SBOM_RELEASE_GATE_RESULT=PASS');
process.exitCode = fail ? 1 : 0;
