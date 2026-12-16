'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const REPO = path.resolve(__dirname, '..', '..');
const COPY = [
  'scripts',
  'backend/package.json', 'backend/package-lock.json',
  'mobile/package.json', 'mobile/package-lock.json',
  'docs/sbom', 'docs/commercial/THIRD_PARTY_LICENSE_INVENTORY_2026-11-24.json'
];
const pkg = JSON.parse(fs.readFileSync(path.join(REPO, 'backend/package.json'), 'utf8'));
const SBOM_REL = `docs/sbom/opscore-v${pkg.version}.cyclonedx.json`;
const INV_REL = 'docs/commercial/THIRD_PARTY_LICENSE_INVENTORY_2026-11-24.json';

function git(cwd, args) {
  return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}
function node(cwd, script, env = {}) {
  try {
    const out = execFileSync(process.execPath, [path.join(cwd, 'scripts', script)], {
      cwd, encoding: 'utf8', env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'pipe']
    });
    return { code: 0, out };
  } catch (error) {
    return { code: error.status || 1, out: `${error.stdout || ''}${error.stderr || ''}` };
  }
}
function fixture() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'opsc-gate-'));
  for (const item of COPY) {
    const src = path.join(REPO, item);
    const dest = path.join(dir, item);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.cpSync(src, dest, { recursive: true });
  }
  git(dir, ['init', '-q']);
  git(dir, ['config', 'user.email', 'gate@opsc.local']);
  git(dir, ['config', 'user.name', 'gate']);
  // The timestamp derives from git history, so the copied inputs must be committed first.
  git(dir, ['add', '-A']);
  git(dir, ['-c', 'commit.gpgsign=false', 'commit', '-q', '-m', 'fixture inputs']);
  assert.equal(node(dir, 'generate-sbom.js').code, 0, 'fixture SBOM generation');
  git(dir, ['add', '-A']);
  git(dir, ['-c', 'commit.gpgsign=false', 'commit', '-q', '-m', 'fixture sbom']);
  assert.equal(node(dir, 'generate-third-party-license-inventory.js').code, 0, 'fixture inventory generation');
  git(dir, ['add', '-A']);
  git(dir, ['-c', 'commit.gpgsign=false', 'commit', '-q', '-m', 'fixture inventory']);
  return dir;
}
const clean = (dir) => fs.rmSync(dir, { recursive: true, force: true });

test('gate passes on a coherent committed SBOM and inventory', () => {
  const dir = fixture();
  try {
    const out = node(dir, 'sbom-release-gate.js');
    assert.equal(out.code, 0, out.out);
    assert.match(out.out, /SBOM_RELEASE_GATE_RESULT=PASS/);
  } finally { clean(dir); }
});

test('SBOM generation is byte-deterministic for identical inputs', () => {
  const dir = fixture();
  try {
    const a = fs.mkdtempSync(path.join(os.tmpdir(), 'sbom-a-'));
    const b = fs.mkdtempSync(path.join(os.tmpdir(), 'sbom-b-'));
    assert.equal(node(dir, 'generate-sbom.js', { OPSC_SBOM_OUT_DIR: a }).code, 0);
    assert.equal(node(dir, 'generate-sbom.js', { OPSC_SBOM_OUT_DIR: b }).code, 0);
    const one = fs.readFileSync(path.join(a, path.basename(SBOM_REL)));
    const two = fs.readFileSync(path.join(b, path.basename(SBOM_REL)));
    assert.ok(one.equals(two), 'two runs produced different bytes');
    assert.ok(one.equals(fs.readFileSync(path.join(dir, SBOM_REL))), 'run differs from committed');
    fs.rmSync(a, { recursive: true, force: true });
    fs.rmSync(b, { recursive: true, force: true });
  } finally { clean(dir); }
});

test('tampered SBOM is rejected by the gate', () => {
  const dir = fixture();
  try {
    const p = path.join(dir, SBOM_REL);
    const bom = JSON.parse(fs.readFileSync(p, 'utf8'));
    bom.components.push({ type: 'library', 'bom-ref': 'pkg:npm/injected@1.0.0', name: 'injected', version: '1.0.0', purl: 'pkg:npm/injected@1.0.0' });
    fs.writeFileSync(p, JSON.stringify(bom, null, 2) + '\n');
    git(dir, ['add', '-A']); git(dir, ['-c', 'commit.gpgsign=false', 'commit', '-q', '-m', 'tamper']);
    const out = node(dir, 'sbom-release-gate.js');
    assert.notEqual(out.code, 0, 'gate accepted a tampered SBOM');
    assert.match(out.out, /FAIL/);
  } finally { clean(dir); }
});

test('stale license inventory is rejected', () => {
  const dir = fixture();
  try {
    const p = path.join(dir, INV_REL);
    const inv = JSON.parse(fs.readFileSync(p, 'utf8'));
    inv.components[0].version = '0.0.0-stale';
    fs.writeFileSync(p, JSON.stringify(inv, null, 2) + '\n');
    git(dir, ['add', '-A']); git(dir, ['-c', 'commit.gpgsign=false', 'commit', '-q', '-m', 'stale']);
    const out = node(dir, 'sbom-release-gate.js');
    assert.notEqual(out.code, 0, 'gate accepted a stale inventory');
  } finally { clean(dir); }
});

test('inventory/SBOM blob hash mismatch is rejected', () => {
  const dir = fixture();
  try {
    const p = path.join(dir, INV_REL);
    const inv = JSON.parse(fs.readFileSync(p, 'utf8'));
    inv.source.gitBlobSha = '0'.repeat(40);
    fs.writeFileSync(p, JSON.stringify(inv, null, 2) + '\n');
    git(dir, ['add', '-A']); git(dir, ['-c', 'commit.gpgsign=false', 'commit', '-q', '-m', 'blob-drift']);
    const out = node(dir, 'verify-sbom.js');
    assert.notEqual(out.code, 0, 'verify accepted a drifted blob hash');
    assert.match(out.out, /FAIL license inventory binds to current SBOM Git blob/);
  } finally { clean(dir); }
});

test('source commit that does not contain the SBOM blob is rejected', () => {
  const dir = fixture();
  try {
    const p = path.join(dir, INV_REL);
    const inv = JSON.parse(fs.readFileSync(p, 'utf8'));
    const orphan = git(dir, ['commit-tree', `${git(dir, ['rev-parse', 'HEAD^{tree}'])}`, '-m', 'orphan']);
    inv.source.commit = orphan;
    inv.source.gitBlobSha = '1'.repeat(40);
    fs.writeFileSync(p, JSON.stringify(inv, null, 2) + '\n');
    git(dir, ['add', '-A']); git(dir, ['-c', 'commit.gpgsign=false', 'commit', '-q', '-m', 'bad-source']);
    const out = node(dir, 'verify-sbom.js');
    assert.notEqual(out.code, 0, 'verify accepted a source commit without the blob');
  } finally { clean(dir); }
});

test('missing license metadata is not silently classified', () => {
  const dir = fixture();
  try {
    const p = path.join(dir, INV_REL);
    const inv = JSON.parse(fs.readFileSync(p, 'utf8'));
    inv.components = inv.components.slice(1);
    fs.writeFileSync(p, JSON.stringify(inv, null, 2) + '\n');
    git(dir, ['add', '-A']); git(dir, ['-c', 'commit.gpgsign=false', 'commit', '-q', '-m', 'drop-component']);
    const out = node(dir, 'verify-sbom.js');
    assert.notEqual(out.code, 0, 'verify accepted an inventory that hides a component');
    assert.match(out.out, /FAIL license inventory covers every SBOM component/);
  } finally { clean(dir); }
});

test('both workflows call one canonical gate and never the raw generators', () => {
  const release = fs.readFileSync(path.join(REPO, '.github/workflows/opscore-secure-release.yml'), 'utf8');
  const deploy = fs.readFileSync(path.join(REPO, '.github/workflows/vercel-deploy.yml'), 'utf8');
  for (const [name, body] of [['secure-release', release], ['vercel-deploy', deploy]]) {
    assert.ok(body.includes('node scripts/sbom-release-gate.js'), `${name} does not call the canonical gate`);
    assert.ok(!/node scripts\/generate-sbom\.js/.test(body), `${name} still calls generate-sbom.js directly`);
    assert.ok(!/node scripts\/generate-third-party-license-inventory\.js/.test(body), `${name} still calls the inventory generator`);
  }
});

test('inventory reproducibility ignores only the squash-variant source.commit', () => {
  const { inventoryBytesEqualIgnoringSourceCommit } = require('../lib/sbom-inventory-reproducibility');
  const base = {
    schemaVersion: 'opscore.third-party-license-inventory.v1',
    status: 'INVENTORY_ONLY_NOT_LEGAL_CLEARANCE',
    source: {
      commit: 'a'.repeat(40),
      gitBlobSha: 'b'.repeat(40),
      committedSbomBlobSha: 'b'.repeat(40),
      workingTreeBlobSha: 'b'.repeat(40),
      uncommittedSbom: false
    },
    totals: { components: 1 },
    components: [{ purl: 'pkg:npm/example@1.0.0', version: '1.0.0' }]
  };
  const afterSquash = structuredClone(base);
  afterSquash.source.commit = 'c'.repeat(40);
  assert.equal(
    inventoryBytesEqualIgnoringSourceCommit(Buffer.from(JSON.stringify(base)), Buffer.from(JSON.stringify(afterSquash))),
    true
  );
});

test('inventory reproducibility still rejects every non-commit provenance or content change', () => {
  const { inventoryBytesEqualIgnoringSourceCommit } = require('../lib/sbom-inventory-reproducibility');
  const base = {
    schemaVersion: 'opscore.third-party-license-inventory.v1',
    status: 'INVENTORY_ONLY_NOT_LEGAL_CLEARANCE',
    source: {
      commit: 'a'.repeat(40),
      gitBlobSha: 'b'.repeat(40),
      committedSbomBlobSha: 'b'.repeat(40),
      workingTreeBlobSha: 'b'.repeat(40),
      uncommittedSbom: false
    },
    totals: { components: 1 },
    components: [{ purl: 'pkg:npm/example@1.0.0', version: '1.0.0' }]
  };
  const tampered = structuredClone(base);
  tampered.source.gitBlobSha = 'd'.repeat(40);
  assert.equal(
    inventoryBytesEqualIgnoringSourceCommit(Buffer.from(JSON.stringify(base)), Buffer.from(JSON.stringify(tampered))),
    false
  );
  const changedComponent = structuredClone(base);
  changedComponent.components[0].version = '9.9.9';
  assert.equal(
    inventoryBytesEqualIgnoringSourceCommit(Buffer.from(JSON.stringify(base)), Buffer.from(JSON.stringify(changedComponent))),
    false
  );
});

test('inventory normalization fails closed for missing or malformed source.commit', () => {
  const { inventoryBytesEqualIgnoringSourceCommit } = require('../lib/sbom-inventory-reproducibility');
  const base = {
    schemaVersion: 'opscore.third-party-license-inventory.v1',
    source: { commit: 'not-a-commit' },
    components: []
  };
  assert.equal(
    inventoryBytesEqualIgnoringSourceCommit(Buffer.from(JSON.stringify(base)), Buffer.from(JSON.stringify(base))),
    false
  );
});


test('script-only package manifest changes do not perturb the lockfile-derived SBOM', () => {
  const dir = fixture();
  try {
    const p = path.join(dir, 'mobile', 'package.json');
    const pkg = JSON.parse(fs.readFileSync(p, 'utf8'));
    pkg.scripts = { ...pkg.scripts, 'ci:script-only-fixture': 'node scripts/verify-mobile.js' };
    fs.writeFileSync(p, JSON.stringify(pkg, null, 2) + '\\n');
    git(dir, ['add', '-A']);
    git(dir, ['-c', 'commit.gpgsign=false', 'commit', '-q', '-m', 'change package script only']);
    const out = node(dir, 'sbom-release-gate.js');
    assert.equal(out.code, 0, out.out);
    assert.match(out.out, /SBOM_RELEASE_GATE_RESULT=PASS/);
  } finally { clean(dir); }
});
