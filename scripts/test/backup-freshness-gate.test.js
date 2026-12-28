'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const gate = require('../../backend/scripts/backup-freshness-gate');

const NOW = '2026-12-29T03:00:00.000Z';

test('freshness gate passes when the newest object is inside the RPO window', () => {
  const verdict = gate.evaluateFreshness({
    nowIso: NOW,
    rpoHours: 24,
    pendingApprovals: 0,
    objects: [{ key: 'k1', lastModified: '2026-12-29T02:41:10.000Z', bytes: 1406726 }]
  });
  assert.equal(verdict.status, 'PASS');
  assert.equal(verdict.code, 'BACKUP_WITHIN_RPO');
  assert.ok(verdict.ageHours < 1);
});

test('freshness gate breaches when the newest object is older than the RPO window', () => {
  const verdict = gate.evaluateFreshness({
    nowIso: NOW,
    rpoHours: 24,
    pendingApprovals: 0,
    objects: [{ key: 'k1', lastModified: '2026-12-27T02:41:10.000Z', bytes: 1406726 }]
  });
  assert.equal(verdict.status, 'BREACH');
  assert.equal(verdict.code, 'BACKUP_AGE_EXCEEDS_RPO');
  assert.ok(verdict.ageHours > 24);
});

test('freshness gate breaches when a scheduled run waits for human approval', () => {
  const verdict = gate.evaluateFreshness({
    nowIso: NOW,
    rpoHours: 24,
    pendingApprovals: 1,
    objects: [{ key: 'k1', lastModified: '2026-12-29T02:41:10.000Z', bytes: 1406726 }]
  });
  assert.equal(verdict.status, 'BREACH');
  assert.equal(verdict.code, 'BACKUP_APPROVAL_PENDING');
});

test('freshness gate breaches when no encrypted object exists', () => {
  const verdict = gate.evaluateFreshness({ nowIso: NOW, rpoHours: 24, pendingApprovals: 0, objects: [] });
  assert.equal(verdict.status, 'BREACH');
  assert.equal(verdict.code, 'BACKUP_OBJECT_ABSENT');
});

test('listing parser keeps only the newest encrypted daily objects', () => {
  const objects = gate.parseListing(JSON.stringify({
    Contents: [
      { Key: 'opscore/postgres/daily/2026/12/28/a.pgdump.aesgcm', LastModified: '2026-12-28T02:47:17.000Z', Size: 1406726 },
      { Key: 'opscore/postgres/daily/2026/12/27/b.pgdump.aesgcm', LastModified: '2026-12-27T02:41:10.000Z', Size: 1400000 },
      { Key: 'opscore/postgres/daily/2026/12/28/notes.txt', LastModified: '2026-12-28T03:00:00.000Z', Size: 10 }
    ]
  }));
  assert.equal(objects.length, 2);
  assert.ok(objects[0].key.endsWith('a.pgdump.aesgcm'));
});

test('freshness gate fails closed when a backup timestamp is in the future', () => {
  const verdict = gate.evaluateFreshness({
    nowIso: NOW,
    rpoHours: 24,
    pendingApprovals: 0,
    objects: [{ key: 'future', lastModified: '2026-12-29T03:00:01.000Z', bytes: 1406726 }]
  });
  assert.equal(verdict.status, 'BREACH');
  assert.equal(verdict.code, 'BACKUP_TIMESTAMP_IN_FUTURE');
});

test('freshness gate uses unrounded age at the exact RPO boundary', () => {
  const verdict = gate.evaluateFreshness({
    nowIso: '2026-12-29T03:00:01.000Z',
    rpoHours: 24,
    pendingApprovals: 0,
    objects: [{ key: 'just-over', lastModified: '2026-12-28T03:00:00.000Z', bytes: 1406726 }]
  });
  assert.equal(verdict.ageHours, 24);
  assert.equal(verdict.status, 'BREACH');
  assert.equal(verdict.code, 'BACKUP_AGE_EXCEEDS_RPO');
});

test('freshness gate selects the newest valid object even if input order is not chronological', () => {
  const verdict = gate.evaluateFreshness({
    nowIso: NOW,
    rpoHours: 24,
    pendingApprovals: 0,
    objects: [
      { key: 'old', lastModified: '2026-12-27T02:41:10.000Z', bytes: 1406726 },
      { key: 'new', lastModified: '2026-12-29T02:41:10.000Z', bytes: 1406726 }
    ]
  });
  assert.equal(verdict.status, 'PASS');
  assert.equal(verdict.newestBackupKey, 'new');
});
