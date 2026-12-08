'use strict';

// Defect prevented: date-dependent artifacts. A path or retention decision that
// depends on the wall clock used to be asserted with a hard-coded month, which
// breaks at the month boundary. Every case below injects the clock.
//
// Timezone note: the adapter derives remote paths in UTC. Africa/Cairo (UTC+2)
// crossing midnight must NOT shift the month, because backups are partitioned
// on UTC so a restore never has to guess the operator's timezone.

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const {
  buildRemotePath,
  verifyObjectLockNotExpired,
  parseRetentionDays
} = require('../scripts/offhost-backup-s3.js');

const CONFIG = { bucket: 'opscore-test-bucket', prefix: 'acceptance' };

function withTZ(tz, fn) {
  const saved = process.env.TZ;
  process.env.TZ = tz;
  try { return fn(); } finally {
    if (saved === undefined) delete process.env.TZ; else process.env.TZ = saved;
  }
}

test('month boundary: the last second of November stays in 2026/11', () => {
  const remote = buildRemotePath(CONFIG, '/tmp/opscore-x.pgdump.aesgcm',
    new Date('2026-11-30T23:59:59.999Z'));
  assert.ok(remote.startsWith('opscore:opscore-test-bucket/acceptance/2026/11/'), remote);
});

test('November -> December rollover switches the partition exactly at 00:00Z', () => {
  const lastSecond = buildRemotePath(CONFIG, '/tmp/a.aesgcm', new Date('2026-11-30T23:59:59.999Z'));
  const firstSecond = buildRemotePath(CONFIG, '/tmp/a.aesgcm', new Date('2026-12-01T00:00:00.000Z'));
  assert.match(lastSecond, /\/2026\/11\//);
  assert.match(firstSecond, /\/2026\/12\//);
});

test('December -> January rollover also advances the year', () => {
  const remote = buildRemotePath(CONFIG, '/tmp/a.aesgcm', new Date('2026-12-31T23:59:59.999Z'));
  const next = buildRemotePath(CONFIG, '/tmp/a.aesgcm', new Date('2027-01-01T00:00:00.000Z'));
  assert.match(remote, /\/2026\/12\//);
  assert.match(next, /\/2027\/01\//);
});

test('UTC is authoritative: Africa/Cairo does not shift the partition', () => {
  // 2026-11-30T23:30Z is already 2026-12-01 01:30 in Cairo; the path must stay 11.
  const instant = new Date('2026-11-30T23:30:00.000Z');
  const utc = withTZ('UTC', () => buildRemotePath(CONFIG, '/tmp/a.aesgcm', instant));
  const cairo = withTZ('Africa/Cairo', () => buildRemotePath(CONFIG, '/tmp/a.aesgcm', instant));
  assert.match(utc, /\/2026\/11\//);
  assert.equal(cairo, utc, 'timezone must not influence the remote partition');
});

test('two artifacts created in the same second get distinct keys and never collide', () => {
  const instant = new Date('2026-12-02T10:15:30.000Z');
  const a = buildRemotePath(CONFIG, '/tmp/opscore-20261202T101530-a.aesgcm', instant);
  const b = buildRemotePath(CONFIG, '/tmp/opscore-20261202T101530-b.aesgcm', instant);
  assert.notEqual(a, b);
  assert.notEqual(path.posix.basename(a), path.posix.basename(b));

  // Same filename in the same second must be refused by the caller via --ignore-existing;
  // assert the hooks add sub-second entropy so this cannot happen in production.
  const hooks = fs.readFileSync(path.join(__dirname, '..', 'scripts', 'self-hosted-install-hooks.sh'), 'utf8');
  const naming = hooks.match(/STAMP="[^"]*"/g) || [];
  assert.ok(naming.length > 0, 'hooks must derive a timestamp stamp');
  assert.ok(naming.some(value => value.includes('%N')),
    'same-second collisions require sub-second precision (%N) in the artifact name');
  assert.ok(hooks.includes('${BASHPID}') || hooks.includes('$$'),
    'concurrent restores in the same second need a process-unique component');
});

test('retention is evaluated against the injected clock, not the wall clock', () => {
  const now = Date.parse('2026-12-02T00:00:00.000Z');
  const valid = {
    'object-lock-mode': 'GOVERNANCE',
    'object-lock-retain-until-date': new Date(now + 86400000).toISOString()
  };
  assert.doesNotThrow(() => verifyObjectLockNotExpired(valid, 'GOVERNANCE', now));

  const expired = {
    'object-lock-mode': 'GOVERNANCE',
    'object-lock-retain-until-date': new Date(now - 1000).toISOString()
  };
  assert.throws(() => verifyObjectLockNotExpired(expired, 'GOVERNANCE', now), /LOCK|RETENTION|EXPIRED/);
});

test('retention parsing rejects malformed values instead of defaulting silently', () => {
  assert.equal(parseRetentionDays('7'), 7);
  for (const bad of ['0', '-1', 'abc', '', 'NaN']) {
    assert.throws(() => parseRetentionDays(bad), /RETENTION|DAYS|INVALID/);
  }
});
