'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const {
  parseListing,
  evaluateFreshness,
  resolveAwsCli,
  listDailyBackups,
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

it('uses safe defaults for invalid RPO and pending-approval inputs', () => {
  const result = evaluateFreshness({
    nowIso: '2026-12-28T12:00:00.000Z',
    rpoHours: '0',
    pendingApprovals: '-1',
    objects: [{ key: 'a.aesgcm', lastModified: '2026-12-28T10:00:00.000Z', bytes: 5000 }]
  });
  assert.equal(result.rpoHours, DEFAULT_RPO_HOURS);
  assert.equal(result.pendingApprovals, 0);
  assert.equal(result.status, 'PASS');
});

it('treats malformed listing contents and invalid object timestamps as empty', () => {
  assert.deepEqual(parseListing(JSON.stringify({ Contents: 'not-an-array' })), []);
  assert.deepEqual(parseListing(JSON.stringify({ Contents: [
    null,
    { Key: 42, LastModified: '2026-12-28T10:00:00.000Z', Size: 2000 },
    { Key: 'bad-date.aesgcm', LastModified: 'not-a-date', Size: 2000 },
    { Key: 'valid.aesgcm', LastModified: '2026-12-28T10:00:00.000Z', Size: '2048' }
  ] })), [{
    key: 'valid.aesgcm',
    lastModified: '2026-12-28T10:00:00.000Z',
    bytes: 2048
  }]);
});

it('prioritizes pending approval over object-size and age breaches', () => {
  const result = evaluateFreshness({
    nowIso: '2026-12-28T12:00:00.000Z',
    rpoHours: 1,
    pendingApprovals: 1,
    objects: [{ key: 'tiny.aesgcm', lastModified: '2026-12-27T00:00:00.000Z', bytes: 10 }]
  });
  assert.equal(result.status, 'BREACH');
  assert.equal(result.code, 'BACKUP_APPROVAL_PENDING');
});

it('resolves the first executable absolute AWS CLI candidate and continues after access errors', () => {
  const attempts = [];
  const resolved = resolveAwsCli((candidate, mode) => {
    attempts.push({ candidate, mode });
    if (candidate === '/usr/local/bin/aws') throw new Error('ENOENT');
  }, ['/usr/local/bin/aws', '/usr/bin/aws']);
  assert.equal(resolved, '/usr/bin/aws');
  assert.deepEqual(attempts.map(x => x.candidate), ['/usr/local/bin/aws', '/usr/bin/aws']);
});

it('fails closed without invoking a command when no absolute AWS CLI is executable', () => {
  let invoked = false;
  assert.throws(() => listDailyBackups('bucket', 'https://b2.example', 'prefix/', {
    candidates: ['/missing/aws'],
    accessSync: () => { throw new Error('ENOENT'); },
    execFileSync: () => { invoked = true; return '{}'; }
  }), /AWS_CLI_NOT_FOUND/);
  assert.equal(invoked, false);
});

it('lists encrypted backups with pinned command arguments and a minimal credential environment', () => {
  let invocation;
  const env = {
    AWS_ACCESS_KEY_ID: 'access-test',
    AWS_SECRET_ACCESS_KEY: 'secret-test',
    AWS_DEFAULT_REGION: '',
    HOME: '',
    PATH: '/unexpected/path',
    UNRELATED_SECRET: 'must-not-propagate'
  };
  const result = listDailyBackups('ops-bucket', 'https://s3.example', 'opscore/daily/', {
    candidates: ['/trusted/aws'],
    accessSync: (candidate, mode) => {
      assert.equal(candidate, '/trusted/aws');
      assert.equal(mode, require('node:fs').constants.X_OK);
    },
    env,
    execFileSync: (...args) => {
      invocation = args;
      return JSON.stringify({ Contents: [
        { Key: 'daily.aesgcm', LastModified: '2026-12-28T11:00:00.000Z', Size: 4096 }
      ] });
    }
  });

  assert.deepEqual(result, [{
    key: 'daily.aesgcm',
    lastModified: '2026-12-28T11:00:00.000Z',
    bytes: 4096
  }]);
  assert.equal(invocation[0], '/trusted/aws');
  assert.deepEqual(invocation[1], [
    's3api', 'list-objects-v2',
    '--endpoint-url', 'https://s3.example',
    '--bucket', 'ops-bucket',
    '--prefix', 'opscore/daily/',
    '--page-size', '1000',
    '--output', 'json'
  ]);
  assert.equal(invocation[2].timeout, 120000);
  assert.equal(invocation[2].env.AWS_DEFAULT_REGION, 'us-west-2');
  assert.equal(invocation[2].env.AWS_EC2_METADATA_DISABLED, 'true');
  assert.equal(invocation[2].env.PATH, '/usr/local/bin:/usr/bin:/bin');
  assert.equal(invocation[2].env.HOME, '/home/runner');
  assert.equal(Object.hasOwn(invocation[2].env, 'UNRELATED_SECRET'), false);
});

it('propagates AWS CLI execution failures to the fail-closed caller', () => {
  assert.throws(() => listDailyBackups('bucket', 'https://s3.example', 'prefix/', {
    candidates: ['/trusted/aws'],
    accessSync: () => {},
    execFileSync: () => { throw new Error('AWS_LIST_DENIED'); }
  }), /AWS_LIST_DENIED/);
});
