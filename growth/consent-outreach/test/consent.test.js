'use strict';
const test = require('node:test');
const assert = require('node:assert');
const c = require('../lib/consent');

test('buildConsentRecord rejects a missing tick', () => {
  assert.throws(() => c.buildConsentRecord({ email: 'a@b.co', company: 'Acme' }), /CONSENT_NOT_GIVEN/);
  assert.throws(() => c.buildConsentRecord({ email: 'a@b.co', company: 'Acme', consent: 'yes' }), /CONSENT_NOT_GIVEN/);
});

test('buildConsentRecord rejects bad email and missing company', () => {
  assert.throws(() => c.buildConsentRecord({ email: 'nope', company: 'Acme', consent: true }), /CONSENT_INVALID_EMAIL/);
  assert.throws(() => c.buildConsentRecord({ email: 'a@b.co', company: ' ', consent: true }), /CONSENT_COMPANY_REQUIRED/);
});

test('record carries versioned text hash and evidence hash', () => {
  const r = c.buildConsentRecord({ email: ' A@B.CO ', company: 'Acme', consent: true, ip: '1.2.3.4' }, { ipSalt: 's', now: () => new Date('2026-12-30T00:00:00Z') });
  assert.equal(r.email, 'a@b.co');
  assert.equal(r.status, 'pending');
  assert.equal(r.consentTextVersion, c.CONSENT_TEXT_VERSION);
  assert.equal(r.consentTextSha256, c.consentTextSha256());
  assert.equal(r.evidenceSha256.length, 64);
  assert.match(r.id, /^cns_/);
});

test('confirm token round-trips and rejects tampering and expiry', () => {
  const r = c.buildConsentRecord({ email: 'a@b.co', company: 'Acme', consent: true });
  const token = c.signConfirmToken(r, 'secret', { now: 1000, ttlMs: 5000 });
  assert.equal(c.verifyConfirmToken(token, 'secret', { now: 2000 }).email, 'a@b.co');
  assert.equal(c.verifyConfirmToken(token, 'other', { now: 2000 }).code, 'TOKEN_BAD_SIGNATURE');
  assert.equal(c.verifyConfirmToken(`${token}x`, 'secret', { now: 2000 }).code, 'TOKEN_BAD_SIGNATURE');
  assert.equal(c.verifyConfirmToken(token, 'secret', { now: 9000 }).code, 'TOKEN_EXPIRED');
  assert.equal(c.verifyConfirmToken('garbage', 'secret').code, 'TOKEN_MALFORMED');
});

test('markConfirmed / markWithdrawn flip status', () => {
  const r = c.buildConsentRecord({ email: 'a@b.co', company: 'Acme', consent: true });
  const conf = c.markConfirmed(r, '2026-12-30T10:00:00Z');
  assert.equal(conf.status, 'confirmed');
  assert.equal(conf.confirmedAt, '2026-12-30T10:00:00Z');
  assert.equal(c.markWithdrawn(conf, '2026-12-31T10:00:00Z').status, 'withdrawn');
});
