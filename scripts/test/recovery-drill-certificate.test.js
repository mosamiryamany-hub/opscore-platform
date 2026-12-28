'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {
  composeCertificate,
  parseDeclarationTimestamp,
  selectNewestBackupObject,
  DEFAULT_RPO_SECONDS,
  DEFAULT_RTO_SECONDS
} = require('../../backend/scripts/run-recovery-drill');

const declaredAt = Date.parse('2026-12-28T10:00:00.000Z');
const recentBackup = {
  bucket: 'b',
  objectKey: 'opscore/postgres/daily/2026/12/28/a.pgdump.aesgcm',
  lastModified: '2026-12-28T02:47:17.000Z',
  bytes: 1406726
};
const restore = {
  target: 'disposable PostgreSQL 18',
  archiveBytes: 1406726,
  tables: 191,
  rows: 10581,
  migrationLedgerRows: 128,
  rlsEnabledTables: 131,
  rlsPolicies: 300,
  status: 'PASS',
  restoreDrill: 'PASS'
};

test('recovery certificate measures RPO at the declared disaster time and RTO from the same declaration', () => {
  const cert = composeCertificate({
    declarationRef: 'DECL-2026-12-28-01',
    declaredAtMs: declaredAt,
    startedAtMs: declaredAt + 5000,
    finishedAtMs: declaredAt + 149000,
    rtoSeconds: DEFAULT_RTO_SECONDS,
    rpoSeconds: DEFAULT_RPO_SECONDS,
    restore,
    source: recentBackup
  });
  assert.equal(cert.status, 'PASS');
  assert.deepEqual(cert.failureCodes, []);
  assert.equal(cert.restoreAccepted, true);
  assert.equal(cert.elapsedSeconds, 149);
  assert.equal(cert.measuredRpoSeconds, 25963);
  assert.equal(cert.withinRpo, true);
  assert.equal(cert.withinRto, true);
  assert.equal(cert.rpoBackupTimestamp, new Date(recentBackup.lastModified).toISOString());
  assert.equal(cert.productionRpoRto, 'NOT_CERTIFIED');
});

test('recovery certificate rejects an over-age backup even when restore time meets RTO', () => {
  const cert = composeCertificate({
    declarationRef: 'DECL-OLD-BACKUP',
    declaredAtMs: declaredAt,
    startedAtMs: declaredAt + 1000,
    finishedAtMs: declaredAt + 149000,
    rtoSeconds: DEFAULT_RTO_SECONDS,
    rpoSeconds: DEFAULT_RPO_SECONDS,
    restore,
    source: { ...recentBackup, lastModified: '2026-12-27T09:59:59.000Z' }
  });
  assert.equal(cert.status, 'FAIL');
  assert.ok(cert.failureCodes.includes('RPO_BREACH'));
  assert.equal(cert.withinRpo, false);
  assert.equal(cert.withinRto, true);
  assert.ok(cert.measuredRpoSeconds > DEFAULT_RPO_SECONDS);
});

test('recovery certificate fails closed when the backup timestamp is missing or malformed', () => {
  for (const value of [undefined, 'yesterday', '2026-12-28T02:47:17']) {
    const cert = composeCertificate({
      declarationRef: 'DECL-MISSING-RPO',
      declaredAtMs: declaredAt,
      startedAtMs: declaredAt,
      finishedAtMs: declaredAt + 1000,
      restore,
      source: { ...recentBackup, lastModified: value }
    });
    assert.equal(cert.status, 'FAIL');
    assert.ok(cert.failureCodes.includes('RPO_EVIDENCE_INVALID'));
    assert.equal(cert.withinRpo, false);
    assert.equal(cert.measuredRpoSeconds, null);
  }
});

test('recovery certificate flags a disaster recovery duration beyond RTO', () => {
  const cert = composeCertificate({
    declarationRef: 'DECL-RTO-BREACH',
    declaredAtMs: declaredAt,
    startedAtMs: declaredAt + 1000,
    finishedAtMs: declaredAt + 9 * 3600 * 1000,
    rtoSeconds: DEFAULT_RTO_SECONDS,
    rpoSeconds: DEFAULT_RPO_SECONDS,
    restore,
    source: recentBackup
  });
  assert.equal(cert.status, 'FAIL');
  assert.ok(cert.failureCodes.includes('RTO_BREACH'));
  assert.equal(cert.withinRto, false);
  assert.equal(cert.withinRpo, true);
});

test('recovery certificate reports combined RPO and RTO breach explicitly', () => {
  const cert = composeCertificate({
    declarationRef: 'DECL-BOTH-BREACH',
    declaredAtMs: declaredAt,
    startedAtMs: declaredAt,
    finishedAtMs: declaredAt + 9 * 3600 * 1000,
    rtoSeconds: DEFAULT_RTO_SECONDS,
    rpoSeconds: DEFAULT_RPO_SECONDS,
    restore,
    source: { ...recentBackup, lastModified: '2026-12-27T09:59:59.000Z' }
  });
  assert.equal(cert.status, 'FAIL');
  assert.ok(cert.failureCodes.includes('RPO_BREACH'));
  assert.ok(cert.failureCodes.includes('RTO_BREACH'));
  assert.equal(cert.withinRpo, false);
  assert.equal(cert.withinRto, false);
});

test('backup selector ignores malformed, undersized and out-of-prefix objects', () => {
  const selected = selectNewestBackupObject({
    Contents: [
      { Key: 'other-prefix/newer.aesgcm', LastModified: '2026-12-28T09:59:00Z', Size: 2000 },
      { Key: 'opscore/postgres/daily/older.aesgcm', LastModified: '2026-12-27T09:00:00Z', Size: 2000 },
      { Key: 'opscore/postgres/daily/malformed.aesgcm', LastModified: 'not-a-time', Size: 2000 },
      { Key: 'opscore/postgres/daily/tiny.aesgcm', LastModified: '2026-12-28T09:59:00Z', Size: 10 },
      { Key: 'opscore/postgres/daily/newest.aesgcm', LastModified: '2026-12-28T09:59:00Z', Size: 3000 }
    ]
  });
  assert.equal(selected.Key, 'opscore/postgres/daily/newest.aesgcm');
  assert.equal(selected.Size, 3000);
});

test('backup selector fails closed when no valid encrypted archive is available', () => {
  assert.throws(
    () => selectNewestBackupObject({ Contents: [{ Key: 'opscore/postgres/daily/not-encrypted.txt', LastModified: '2026-12-28T09:59:00Z', Size: 3000 }] }),
    /RECOVERY_DRILL_NO_VALID_BACKUP_OBJECT/
  );
});

test('disaster declaration timestamps require an explicit timezone', () => {
  assert.equal(parseDeclarationTimestamp('2026-12-28T10:00:00Z'), Date.parse('2026-12-28T10:00:00Z'));
  assert.equal(parseDeclarationTimestamp('2026-12-28T12:00:00+02:00'), Date.parse('2026-12-28T12:00:00+02:00'));
  assert.ok(Number.isNaN(parseDeclarationTimestamp('2026-12-28T10:00:00')));
  assert.ok(Number.isNaN(parseDeclarationTimestamp('not-a-timestamp')));
});

test('recovery certificate rejects a backup uploaded after the disaster declaration', () => {
  const cert = composeCertificate({
    declarationRef: 'DECL-FUTURE-BACKUP',
    declaredAtMs: declaredAt,
    startedAtMs: declaredAt + 1000,
    finishedAtMs: declaredAt + 149000,
    rtoSeconds: DEFAULT_RTO_SECONDS,
    rpoSeconds: DEFAULT_RPO_SECONDS,
    restore,
    source: { ...recentBackup, lastModified: '2026-12-28T10:00:01.000Z' }
  });
  assert.equal(cert.status, 'FAIL');
  assert.ok(cert.failureCodes.includes('RPO_EVIDENCE_INVALID'));
  assert.equal(cert.measuredRpoSeconds, null);
});

test('recovery certificate rejects impossible restore timing before declaration or before start', () => {
  const beforeDeclaration = composeCertificate({
    declarationRef: 'DECL-START-BEFORE',
    declaredAtMs: declaredAt,
    startedAtMs: declaredAt - 1000,
    finishedAtMs: declaredAt + 149000,
    rtoSeconds: DEFAULT_RTO_SECONDS,
    rpoSeconds: DEFAULT_RPO_SECONDS,
    restore,
    source: recentBackup
  });
  assert.equal(beforeDeclaration.status, 'FAIL');
  assert.ok(beforeDeclaration.failureCodes.includes('RTO_EVIDENCE_INVALID'));
  assert.equal(beforeDeclaration.elapsedSeconds, null);

  const finishBeforeStart = composeCertificate({
    declarationRef: 'DECL-FINISH-BEFORE-START',
    declaredAtMs: declaredAt,
    startedAtMs: declaredAt + 5000,
    finishedAtMs: declaredAt + 4000,
    rtoSeconds: DEFAULT_RTO_SECONDS,
    rpoSeconds: DEFAULT_RPO_SECONDS,
    restore,
    source: recentBackup
  });
  assert.equal(finishBeforeStart.status, 'FAIL');
  assert.ok(finishBeforeStart.failureCodes.includes('RTO_EVIDENCE_INVALID'));
  assert.equal(finishBeforeStart.elapsedSeconds, null);
});
