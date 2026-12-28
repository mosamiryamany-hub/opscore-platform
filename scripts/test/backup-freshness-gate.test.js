'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const {
  parseListing,
  evaluateFreshness,
  resolveAwsCli,
  MIN_OBJECT_BYTES,
  DEFAULT_RPO_HOURS
} = require('../../backend/scripts/backup-freshness-gate.js');

describe('backup-freshness-gate', () => {
  it('passes when newest object is inside RPO', () => {
    const now = '2026-12-28T12:00:00.000Z';
    const result = evaluateFreshness({
      nowIso: now,
      rpoHours: 24,
      pendingApprovals: 0,
      objects: [{ key: 'a.aesgcm', lastModified: '2026-12-28T10:00:00.000Z', bytes: 5000 }]
    });
    assert.equal(result.status, 'PASS');
    assert.equal(result.code, 'BACKUP_WITHIN_RPO');
    assert.equal(DEFAULT_RPO_HOURS, 24);
    assert.ok(MIN_OBJECT_BYTES >= 1024);
  });

  it('breaches when newest object exceeds RPO', () => {
    const result = evaluateFreshness({
      nowIso: '2026-12-28T12:00:00.000Z',
      rpoHours: 24,
      pendingApprovals: 0,
      objects: [{ key: 'a.aesgcm', lastModified: '2026-12-26T10:00:00.000Z', bytes: 5000 }]
    });
    assert.equal(result.status, 'BREACH');
    assert.equal(result.code, 'BACKUP_AGE_EXCEEDS_RPO');
  });

  it('breaches when approval is pending', () => {
    const result = evaluateFreshness({
      nowIso: '2026-12-28T12:00:00.000Z',
      rpoHours: 24,
      pendingApprovals: 2,
      objects: [{ key: 'a.aesgcm', lastModified: '2026-12-28T10:00:00.000Z', bytes: 5000 }]
    });
    assert.equal(result.status, 'BREACH');
    assert.equal(result.code, 'BACKUP_APPROVAL_PENDING');
  });

  it('breaches when no encrypted object exists', () => {
    const result = evaluateFreshness({
      nowIso: '2026-12-28T12:00:00.000Z',
      rpoHours: 24,
      pendingApprovals: 0,
      objects: []
    });
    assert.equal(result.status, 'BREACH');
    assert.equal(result.code, 'BACKUP_OBJECT_ABSENT');
  });

  it('breaches when object is too small', () => {
    const result = evaluateFreshness({
      nowIso: '2026-12-28T12:00:00.000Z',
      rpoHours: 24,
      pendingApprovals: 0,
      objects: [{ key: 'a.aesgcm', lastModified: '2026-12-28T10:00:00.000Z', bytes: 10 }]
    });
    assert.equal(result.status, 'BREACH');
    assert.equal(result.code, 'BACKUP_OBJECT_TOO_SMALL');
  });

  it('rejects invalid now timestamp', () => {
    assert.throws(() => evaluateFreshness({ nowIso: 'not-a-date', objects: [] }), /NOW_TIMESTAMP_INVALID/);
  });

  it('parseListing keeps only newest encrypted daily objects', () => {
    const raw = JSON.stringify({
      Contents: [
        { Key: 'x.aesgcm', LastModified: '2026-12-28T09:00:00.000Z', Size: 2000 },
        { Key: 'y.txt', LastModified: '2026-12-28T10:00:00.000Z', Size: 2000 },
        { Key: 'z.aesgcm', LastModified: '2026-12-28T11:00:00.000Z', Size: 3000 }
      ]
    });
    const list = parseListing(raw);
    assert.equal(list.length, 2);
    assert.equal(list[0].key, 'z.aesgcm');
  });

  it('parseListing throws on invalid JSON', () => {
    assert.throws(() => parseListing('not-json'), /BACKUP_LISTING_NOT_JSON/);
  });

  it('resolveAwsCli returns string or null', () => {
    const bin = resolveAwsCli();
    assert.ok(bin === null || typeof bin === 'string');
  });
});
