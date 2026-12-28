'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { composeCertificate, parseDeclarationTimestamp, resolveSafeOutputPath, createRecoveryWorkDir, DEFAULT_RTO_SECONDS } = require('../../backend/scripts/run-recovery-drill');

test('recovery drill certificate reports the measured elapsed time against the certified RTO', () => {
  const start = Date.parse('2026-12-28T10:00:00.000Z');
  const cert = composeCertificate({
    declarationRef: 'DECL-2026-12-28-01',
    declaredAtMs: start - 300000,
    startedAtMs: start,
    finishedAtMs: start + 149000,
    rtoSeconds: DEFAULT_RTO_SECONDS,
    restore: { target: 'disposable PostgreSQL 18', archiveBytes: 1406726, tables: 191, rows: 10581, migrationLedgerRows: 128, rlsEnabledTables: 131, rlsPolicies: 300, restoreDrill: 'PASS' },
    source: { bucket: 'b', objectKey: 'k', lastModified: '2026-12-28T02:47:17.000Z', bytes: 1406726 }
  });
  assert.equal(cert.status, 'PASS');
  assert.equal(cert.elapsedSeconds, 449);
  assert.equal(cert.declaredAt, new Date(start - 300000).toISOString());
  assert.equal(cert.drillStartedAt, new Date(start).toISOString());
  assert.equal(cert.withinRto, true);
  assert.equal(cert.declarationRef, 'DECL-2026-12-28-01');
  assert.equal(cert.restoredTables, 191);
  assert.equal(cert.rlsEnabledTables, 131);
  assert.equal(cert.productionRpoRto, 'NOT_CERTIFIED');
});

test('recovery drill certificate flags an RTO breach', () => {
  const start = Date.parse('2026-12-28T10:00:00.000Z');
  const cert = composeCertificate({
    declarationRef: 'DECL-2',
    declaredAtMs: start,
    startedAtMs: start + 60 * 1000,
    finishedAtMs: start + 9 * 3600 * 1000,
    rtoSeconds: DEFAULT_RTO_SECONDS,
    restore: { restoreDrill: 'PASS' }
  });
  assert.equal(cert.status, 'RTO_BREACH');
  assert.equal(cert.withinRto, false);
});

test('disaster declaration timestamps require an explicit timezone', () => {
  assert.equal(parseDeclarationTimestamp('2026-12-28T10:00:00Z'), Date.parse('2026-12-28T10:00:00Z'));
  assert.equal(parseDeclarationTimestamp('2026-12-28T12:00:00+02:00'), Date.parse('2026-12-28T12:00:00+02:00'));
  assert.ok(Number.isNaN(parseDeclarationTimestamp('2026-12-28T10:00:00')));
  assert.ok(Number.isNaN(parseDeclarationTimestamp('not-a-timestamp')));
});

test('recovery output path requires RUNNER_TEMP and a JSON file within that root', () => {
  assert.throws(() => resolveSafeOutputPath('/tmp/certificate.json', ''), /RECOVERY_DRILL_RUNNER_TEMP_REQUIRED/);
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'opscore-recovery-path-'));
  const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'opscore-recovery-outside-'));
  try {
    assert.equal(resolveSafeOutputPath(path.join(root, 'certificate.json'), root), path.join(root, 'certificate.json'));
    assert.throws(() => resolveSafeOutputPath(path.join(root, 'certificate.txt'), root), /RECOVERY_DRILL_OUTPUT_INVALID/);
    assert.throws(() => resolveSafeOutputPath(path.join(outside, 'certificate.json'), root), /RECOVERY_DRILL_OUTPUT_INVALID/);
    assert.throws(() => resolveSafeOutputPath('', root), /RECOVERY_DRILL_OUTPUT_INVALID/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
    fs.rmSync(outside, { recursive: true, force: true });
  }
});

test('recovery output path rejects symlinks and non-file targets', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'opscore-recovery-symlink-'));
  try {
    const target = path.join(root, 'target.json');
    fs.writeFileSync(target, '{}');
    const link = path.join(root, 'link.json');
    fs.symlinkSync(target, link);
    const directory = path.join(root, 'folder.json');
    fs.mkdirSync(directory);
    assert.throws(() => resolveSafeOutputPath(link, root), /RECOVERY_DRILL_OUTPUT_INVALID/);
    assert.throws(() => resolveSafeOutputPath(directory, root), /RECOVERY_DRILL_OUTPUT_INVALID/);
    assert.equal(resolveSafeOutputPath(target, root), target);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('recovery work directory is created under RUNNER_TEMP with mode 0700', () => {
  assert.throws(() => createRecoveryWorkDir(''), /RECOVERY_DRILL_RUNNER_TEMP_REQUIRED/);
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'opscore-recovery-work-'));
  try {
    const workDir = createRecoveryWorkDir(root, fs, () => Buffer.from('a1b2c3d4e5f6', 'hex'));
    assert.ok(workDir.startsWith(root + path.sep));
    assert.equal(fs.statSync(workDir).isDirectory(), true);
    assert.equal((fs.statSync(workDir).mode & 0o777).toString(8), '700');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
