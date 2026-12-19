'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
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

test('web OIDC callback notifies the configured owner only for verified unlinked identities', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', 'src', 'server.js'), 'utf8');
  const start = source.indexOf("if (req.method === 'GET' && url.pathname === '/api/v1/auth/oidc/callback')");
  const end = source.indexOf("if (req.method === 'GET' && url.pathname === '/api/v1/auth/oidc/config')", start);
  assert.ok(start >= 0 && end > start, 'web OIDC callback must exist');
  const route = source.slice(start, end);
  assert.match(route, /verifyOidcIdToken\(tokenPayload\.id_token, pending\.nonce\)/);
  assert.match(route, /\['OIDC_IDENTITY_NOT_LINKED', 'OIDC_USER_NOT_PROVISIONED'\]/);
  assert.match(route, /notifyOwnerOfIdentityAccessRequest\(verifiedIdentity, pending\?\.provider\)/);
  assert.match(route, /sso_status=access_request_sent/);
  assert.doesNotMatch(route, /OIDC_AUTO_LINK_EMAIL\s*=\s*['"]true/);
});
