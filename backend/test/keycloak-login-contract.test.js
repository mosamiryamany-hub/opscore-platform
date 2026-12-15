'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const server = fs.readFileSync(path.join(root, 'src/server.js'), 'utf8');
const security = fs.readFileSync(path.join(root, 'src/security.js'), 'utf8');
const html = fs.readFileSync(path.join(root, 'web/control-plane.html'), 'utf8');
const client = fs.readFileSync(path.join(root, 'web/control-plane.js'), 'utf8');

test('Keycloak config endpoint exposes only public issuer and client metadata', () => {
  assert.match(server, /GET' && url\.pathname === '\/api\/v1\/auth\/oidc\/config'/);
  assert.match(server, /clientId: audience, providers:/);
});

test('Authorization start uses allowlisted broker aliases and S256 PKCE', () => {
  assert.match(server, /providers = new Set\(\['google', 'github', 'microsoft', 'apple', 'facebook'\]\)/);
  assert.match(server, /code_challenge_method: 'S256'/);
  assert.match(server, /kc_idp_hint: provider/);
  assert.match(server, /OIDC_CLIENT_SECRET/);
  assert.match(server, /OIDC_REDIRECT_URI/);
});

test('Callback binds state to an HttpOnly signed cookie and validates nonce server-side', () => {
  assert.match(server, /__Host-opscore_oidc_state=/);
  assert.match(server, /crypto\.createHmac\('sha256', stateSecret\)/);
  assert.match(server, /crypto\.timingSafeEqual\(actual, expected\)/);
  assert.match(server, /pending\.state !== returnedState/);
  assert.match(server, /verifyOidcIdToken\(tokenPayload\.id_token, pending\.nonce\)/);
  assert.match(server, /__Host-opscore_session=.*HttpOnly; Secure; Path=\/; SameSite=Strict/);
});

test('Control Plane exposes the five configured Keycloak broker entry points', () => {
  for (const provider of ['google', 'github', 'microsoft', 'apple', 'facebook']) {
    assert.match(html, new RegExp('data-oidc-provider="' + provider + '"'));
  }
  assert.match(client, /window\.location\.assign\('\/api\/v1\/auth\/oidc\/start/);
});

test('Browser performs only same-origin requests and stores no provider tokens', () => {
  assert.match(client, /request\('\/api\/v1\/auth\/oidc\/config'/);
  assert.doesNotMatch(client, /localStorage\.(setItem|getItem)\([^)]*(token|id_token)/i);
  assert.doesNotMatch(client, /fetch\([^)]*token_endpoint/);
});

test('OIDC ID tokens require iat and validate azp whenever the claim is present', () => {
  assert.match(security, /!Number\.isFinite\(Number\(payload\.iat\)\)/);
  assert.match(security, /payload\.azp !== undefined && payload\.azp !== audience/);
  assert.match(security, /audiences\.length > 1 && payload\.azp !== audience/);
  assert.match(security, /typeof payload\\.exp !== 'number'/);
  assert.match(security, /typeof payload\\.iat !== 'number'/);
  assert.match(security, /typeof payload\\.sub !== 'string'/);
  assert.match(security, /audiences\\.every\\(value => typeof value === 'string'/);
});

test('OIDC account linking requires the IdP email_verified claim to be the boolean true', () => {
  assert.match(security, /payload\.email_verified !== true/);
});

test('Native mobile OIDC uses an exact custom redirect, S256 PKCE and server-side code exchange', () => {
  assert.match(server, /mobileOidcRedirectUri/);
  assert.match(server, /OIDC_MOBILE_REDIRECT_URI/);
  const mobileStart = server.slice(server.indexOf("url.pathname === '/api/v1/auth/oidc/mobile-start'"), server.indexOf("url.pathname === '/api/v1/auth/oidc/mobile-exchange'"));
  assert.match(mobileStart, /new Set\(\['google','github','microsoft','apple'\]\)/);
  assert.doesNotMatch(mobileStart, /facebook/);
  assert.match(server, /redirectUri !== 'opscore:\/\/auth\/callback'/);
  assert.match(server, /callback\.protocol !== 'opscore:'/);
  assert.match(server, /callback\.hostname !== 'auth'/);
  assert.match(server, /callback\.pathname !== '\/callback'/);
  assert.match(server, /oidc\/mobile-start/);
  assert.match(server, /code_challenge_method: 'S256'/);
  assert.match(server, /kc_idp_hint: provider/);
  assert.match(server, /oidc\/mobile-exchange/);
  assert.match(server, /code_verifier: codeVerifier/);
  assert.match(server, /verifyOidcIdToken\(tokenPayload\.id_token, nonce\)/);
  assert.match(server, /token: out\.token/);
});
