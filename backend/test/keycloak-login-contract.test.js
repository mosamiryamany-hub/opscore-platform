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

test('email and password are the only enabled authentication mode regardless of stale AUTH_MODE', () => {
  const gate = security.slice(security.indexOf('function authProviderGate()'), security.indexOf('module.exports'));
  assert.match(gate, /return 'local'/);
  assert.doesNotMatch(gate, /oidcIssuerConfig\(\)|process\.env\.AUTH_MODE/);
});

test('control plane renders password login only and contains no social or OTP controls', () => {
  assert.match(html, /id="loginForm"/);
  assert.match(html, /name="email"/);
  assert.match(html, /name="password"/);
  assert.doesNotMatch(html, /data-oidc-provider|id="otpLogin"|otpRequestBtn|otpVerifyBtn|id="createAccount"/);
  assert.doesNotMatch(client, /startOidcLogin|oidcMobileStart|otp\/request|otp\/verify/);
  assert.match(client, /function initializeOidc\(\)[\s\S]*?loginForm'\)\.hidden = false/);
});

test('all web and native external-provider endpoints fail closed under the password-only gate', () => {
  for (const route of ['/api/v1/auth/oidc/start','/api/v1/auth/oidc/callback','/api/v1/auth/oidc/mobile-start','/api/v1/auth/oidc/mobile-exchange','/api/v1/auth/oidc/exchange']) {
    assert.ok(server.includes(route), 'legacy route remains explicitly guarded: ' + route);
  }
  assert.match(server, /!\['oidc', 'hybrid'\]\.includes\(authProviderGate\(\)\)/);
  assert.match(server, /authProviderGate\(\) !== 'oidc'/);
  assert.match(server, /authProviderGate\(\) === 'oidc'/);
  assert.match(server, /enabled: false, reason: 'AUTH_MODE_OIDC_REQUIRED'/);
});

test('OTP login request and verify endpoints are disabled while config advertises disabled', () => {
  assert.match(server, /OTP_LOGIN_DISABLED/);
  assert.match(server, /reason: 'EMAIL_PASSWORD_ONLY_AUTH'/);
  assert.match(server, /enabled: false, mode: 'local'/);
});

test('password login endpoint remains available and owner notifications remain best-effort', () => {
  assert.match(server, /store\.loginAsync\(b\.email, b\.password, b\.organizationId\)/);
  assert.match(server, /notifyOwnerOfSuccessfulLogin\(\{ email: out\.user\?\.email \|\| b\.email, provider: 'password', origin: 'web' \}\)/);
  assert.match(server, /Notification delivery is best-effort and must never invalidate a valid session/);
});

test('Resend remains an independent notification adapter', () => {
  const notifications = fs.readFileSync(path.join(root, 'src/adapters/notifications.js'), 'utf8');
  assert.match(notifications, /provider === 'resend'/);
  assert.match(notifications, /function providerStatus\(/);
  assert.match(server, /notifySendEmail/);
  assert.doesNotMatch(server.slice(server.indexOf("if (req.method === 'POST' && url.pathname === '/api/v1/auth/login')"), server.indexOf("if (req.method === 'POST' && url.pathname === '/api/v1/auth/logout')")), /createEmailOtp|otp\.issue|otp\.consume/);
});
