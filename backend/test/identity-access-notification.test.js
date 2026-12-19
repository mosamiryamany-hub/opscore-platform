'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createIdentityAccessNotifier } = require('../src/identity-access-notification');

test('verified unlinked OIDC identity sends an owner review email without auto-provisioning', async () => {
  let sent;
  const notify = createIdentityAccessNotifier({
    env: { OPSC_IDENTITY_OWNER_EMAIL: 'owner@example.com' },
    clock: () => new Date('2026-12-19T12:00:00.000Z'),
    sendEmail: async payload => { sent = payload; return { provider: 'sendgrid', status: 'accepted', statusCode: 202 }; }
  });
  const result = await notify({
    email: 'Buyer@Example.com', emailVerified: true,
    issuer: 'https://identity.example/realms/opscore/', subject: 'provider-subject-raw'
  }, 'google');
  assert.equal(result.status, 'email_accepted');
  assert.equal(result.ownerEmail, 'owner@example.com');
  assert.equal(sent.to, 'owner@example.com');
  assert.match(sent.subject, /owner review required/);
  assert.match(sent.text, /Verified email: buyer@example.com/);
  assert.match(sent.text, /Identity provider: google/);
  assert.match(sent.text, /No user, organization, membership, role, or session was created/);
  assert.doesNotMatch(sent.text, /provider-subject-raw/);
  assert.match(sent.text, /Identity fingerprint \(SHA-256\): [a-f0-9]{64}/);
});

test('owner email is mandatory and missing configuration fails closed', async () => {
  const notify = createIdentityAccessNotifier({ env: {}, sendEmail: async () => ({ status: 'accepted' }) });
  await assert.rejects(
    notify({ email: 'user@example.com', emailVerified: true, issuer: 'https://id.example', subject: 'sub' }, 'github'),
    error => error.code === 'OIDC_ACCESS_REQUEST_OWNER_EMAIL_NOT_CONFIGURED'
  );
});

test('unverified identities and unsupported providers cannot trigger owner email', async () => {
  let called = false;
  const notify = createIdentityAccessNotifier({
    env: { OPSC_IDENTITY_OWNER_EMAIL: 'owner@example.com' },
    sendEmail: async () => { called = true; return { status: 'accepted' }; }
  });
  await assert.rejects(
    notify({ email: 'user@example.com', emailVerified: false, issuer: 'https://id.example', subject: 'sub' }, 'google'),
    error => error.code === 'OIDC_ACCESS_REQUEST_IDENTITY_INVALID'
  );
  await assert.rejects(
    notify({ email: 'user@example.com', emailVerified: true, issuer: 'https://id.example', subject: 'sub' }, 'unknown'),
    error => error.code === 'OIDC_ACCESS_REQUEST_IDENTITY_INVALID'
  );
  assert.equal(called, false);
});

test('provider rejection is not represented as a successful request', async () => {
  const notify = createIdentityAccessNotifier({
    env: { OPSC_IDENTITY_OWNER_EMAIL: 'owner@example.com' },
    sendEmail: async () => ({ provider: 'sendgrid', status: 'queued' })
  });
  await assert.rejects(
    notify({ email: 'user@example.com', emailVerified: true, issuer: 'https://id.example', subject: 'sub' }, 'microsoft'),
    error => error.code === 'OIDC_ACCESS_REQUEST_EMAIL_NOT_ACCEPTED'
  );
});
