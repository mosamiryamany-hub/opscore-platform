'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { oidcHttpsEndpoint, postOidcForm, sanitizeOidcRequestPath } = require('../src/oidc-endpoint');

const issuer = 'https://identity.example.test/tenant';

test('accepts relative and absolute HTTPS endpoints on the exact issuer origin', () => {
  assert.equal(oidcHttpsEndpoint('/protocol/openid-connect/token', issuer).href,
    'https://identity.example.test/protocol/openid-connect/token');
  assert.equal(oidcHttpsEndpoint('https://identity.example.test/authorize?client_id=ops', issuer).href,
    'https://identity.example.test/authorize?client_id=ops');
});

test('rejects an absolute endpoint on an attacker-controlled origin', () => {
  assert.throws(() => oidcHttpsEndpoint('https://attacker.example/collect', issuer),
    { message: 'OIDC_ENDPOINT_ORIGIN_INVALID' });
});

test('rejects protocol-relative cross-origin endpoints', () => {
  assert.throws(() => oidcHttpsEndpoint('//attacker.example/collect', issuer),
    { message: 'OIDC_ENDPOINT_ORIGIN_INVALID' });
});

test('rejects HTTP downgrade endpoints even when the host matches', () => {
  assert.throws(() => oidcHttpsEndpoint('http://identity.example.test/token', issuer),
    { message: 'OIDC_ENDPOINT_ORIGIN_INVALID' });
});

test('rejects non-HTTPS or credential-bearing issuer configuration', () => {
  assert.throws(() => oidcHttpsEndpoint('/token', 'http://identity.example.test/tenant'),
    { message: 'OIDC_ISSUER_PROTOCOL_INVALID' });
  assert.throws(() => oidcHttpsEndpoint('/token', 'https://user:pass@identity.example.test/tenant'),
    { message: 'OIDC_ISSUER_PROTOCOL_INVALID' });
});

test('rejects malformed endpoint and empty endpoint input', () => {
  assert.throws(() => oidcHttpsEndpoint('http://[::1', issuer));
  assert.throws(() => oidcHttpsEndpoint('', issuer), { message: 'OIDC_ENDPOINT_ORIGIN_INVALID' });
});

test('does not retain endpoint userinfo when rebuilding an accepted same-origin URL', () => {
  const endpoint = oidcHttpsEndpoint('https://user:pass@identity.example.test/token', issuer);
  assert.equal(endpoint.href, 'https://identity.example.test/token');
  assert.equal(endpoint.username, '');
  assert.equal(endpoint.password, '');
});

test('postOidcForm rejects cross-origin token endpoints before connecting', async () => {
  await assert.rejects(
    async () => postOidcForm(issuer, 'https://attacker.example/token', { grant_type: 'authorization_code' }),
    (err) => err && err.message === 'OIDC_ENDPOINT_ORIGIN_INVALID'
  );
});

test('sanitizeOidcRequestPath strips disallowed characters and rejects traversal', () => {
  assert.equal(sanitizeOidcRequestPath('/oauth/token', ''), '/oauth/token');
  assert.throws(() => sanitizeOidcRequestPath('/../etc/passwd', ''), { message: 'OIDC_ENDPOINT_ORIGIN_INVALID' });
  assert.throws(() => sanitizeOidcRequestPath('//evil', ''), { message: 'OIDC_ENDPOINT_ORIGIN_INVALID' });
});
