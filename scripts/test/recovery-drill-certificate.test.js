'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { composeCertificate, parseDeclarationTimestamp, DEFAULT_RTO_SECONDS } = require('../../backend/scripts/run-recovery-drill');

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
