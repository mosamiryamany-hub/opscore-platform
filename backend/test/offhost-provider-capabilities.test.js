'use strict';

// Defect prevented: declaring Object Lock / versioning / retention guarantees
// that the provider never returned, treating B2 and R2 as interchangeable.

const test = require('node:test');
const assert = require('node:assert');
const {
  planCapabilityContract,
  normaliseProvider,
  PROVIDER_PROFILES
} = require('../scripts/offhost-provider-capabilities.js');

const NOW = Date.parse('2026-12-02T10:00:00.000Z');
const OBSERVED_OK = {
  versioning: 'Enabled',
  objectLock: 'GOVERNANCE',
  retainUntilDate: new Date(NOW + 8 * 86400000).toISOString()
};

test('B2 fails closed when object lock is requested', () => {
  assert.throws(() => planCapabilityContract(
    { provider: 'b2', objectLockMode: 'GOVERNANCE', retentionDays: 7 },
    { versioning: 'Enabled' },
    { now: NOW }
  ), /OFFHOST_PROVIDER_CAPABILITY_UNSUPPORTED/);
});

test('B2 accepts versioning only when read back as Enabled', () => {
  const ok = planCapabilityContract(
    { provider: 'b2', requireVersioning: true },
    { versioning: 'Enabled' },
    { now: NOW }
  );
  assert.equal(ok.status, 'PASS');
  assert.equal(ok.evidenced.versioning, 'Enabled');

  assert.throws(() => planCapabilityContract(
    { provider: 'b2', requireVersioning: true },
    { versioning: 'Suspended' },
    { now: NOW }
  ), /OFFHOST_PROVIDER_CAPABILITY_UNVERIFIED/);

  assert.throws(() => planCapabilityContract(
    { provider: 'b2', requireVersioning: true },
    {},
    { now: NOW }
  ), /OFFHOST_PROVIDER_CAPABILITY_UNVERIFIED/);
});

test('AWS passes with full evidence and rejects a mode mismatch', () => {
  const ok = planCapabilityContract(
    { provider: 'aws', objectLockMode: 'GOVERNANCE', retentionDays: 7, requireVersioning: true },
    OBSERVED_OK,
    { now: NOW }
  );
  assert.equal(ok.status, 'PASS');
  assert.equal(ok.capabilities.objectLock.supported, true);

  assert.throws(() => planCapabilityContract(
    { provider: 'aws', objectLockMode: 'COMPLIANCE', retentionDays: 7 },
    OBSERVED_OK,
    { now: NOW }
  ), /OFFHOST_PROVIDER_CAPABILITY_MISMATCH/);
});

test('retention shorter than the requested window is rejected', () => {
  assert.throws(() => planCapabilityContract(
    { provider: 'aws', retentionDays: 30 },
    { retainUntilDate: new Date(NOW + 2 * 86400000).toISOString() },
    { now: NOW }
  ), /OFFHOST_PROVIDER_RETENTION_INSUFFICIENT/);
});

test('retention longer than requested is accepted', () => {
  const result = planCapabilityContract(
    { provider: 'aws', retentionDays: 7 },
    { retainUntilDate: new Date(NOW + 60 * 86400000).toISOString() },
    { now: NOW }
  );
  assert.equal(result.status, 'PASS');
});

test('generic S3-compatible endpoint is protocol-only and fails closed on guarantees', () => {
  const result = planCapabilityContract({ provider: 's3compatible' }, {}, { now: NOW });
  assert.equal(result.status, 'PASS');
  assert.equal(result.protocolOnly, true);

  for (const capability of ['objectLockMode', 'requireVersioning']) {
    assert.throws(() => planCapabilityContract({ provider: 's3compatible', [capability]: true }, {}, { now: NOW }),
      /OFFHOST_PROVIDER_CAPABILITY_UNSUPPORTED/);
  }
});

test('normaliseProvider maps aliases and defaults to s3compatible', () => {
  assert.equal(normaliseProvider('AWS'), 'aws');
  assert.equal(normaliseProvider('Backblaze'), 'b2');
  assert.equal(normaliseProvider('cloudflare-r2'), 'r2');
  assert.equal(normaliseProvider(''), 's3compatible');
  assert.equal(normaliseProvider('wasabi'), 's3compatible');
});

test('every provider profile states its unsupported capabilities with a reason', () => {
  for (const [key, profile] of Object.entries(PROVIDER_PROFILES)) {
    for (const [capability, declared] of Object.entries(profile)) {
      if (capability === 'label') continue;
      if (declared.supported === false) {
        assert.ok(declared.reason, key + '.' + capability + ' must state why it is unsupported');
      } else {
        assert.ok(declared.evidence || declared.reason, key + '.' + capability + ' must state its evidence');
      }
    }
  }
});
