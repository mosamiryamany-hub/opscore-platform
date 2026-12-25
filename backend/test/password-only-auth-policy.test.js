'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const read = relative => fs.readFileSync(path.join(__dirname, '..', relative), 'utf8');
const server = read('src/server.js');
const security = require('../src/security');
const html = read('web/control-plane.html');
const browser = read('web/control-plane.js');

test('the active authentication provider is always local email/password regardless of legacy deployment mode', () => {
  const original = process.env.AUTH_MODE;
  try {
    for (const mode of ['local', 'email_otp', 'oidc', 'hybrid', 'google', 'sso']) {
      process.env.AUTH_MODE = mode;
      assert.equal(security.authProviderGate(), 'local', mode);
    }
  } finally {
    if (original === undefined) delete process.env.AUTH_MODE;
    else process.env.AUTH_MODE = original;
  }
});

test('OTP login endpoints are permanently disabled and OTP is not wired to Resend', () => {
  assert.match(server, /OTP_LOGIN_DISABLED/);
  assert.match(server, /enabled: false, mode: 'local', reason: 'EMAIL_PASSWORD_ONLY_AUTH'/);
  assert.doesNotMatch(server, /require\(['"]\.\/email-login-otp['"]\)/);
  assert.doesNotMatch(server, /notifySendEmail/);
});

test('Resend remains available for non-login notification integrations', () => {
  const notifications = read('src/adapters/notifications.js');
  assert.ok(server.includes("require('./adapters/notifications').sendEmail"));
  assert.ok(notifications.includes('RESEND_API_KEY'));
  assert.ok(notifications.includes('https://api.resend.com/emails'));
});

test('all OIDC entry, callback, exchange and config endpoints fail closed behind the local-only gate', () => {
  const routes = [
    '/api/v1/auth/oidc/mobile-start',
    '/api/v1/auth/oidc/mobile-exchange',
    '/api/v1/auth/oidc/start',
    '/api/v1/auth/oidc/callback',
    '/api/v1/auth/oidc/config',
    '/api/v1/auth/oidc/exchange'
  ];
  for (const route of routes) {
    const index = server.indexOf(route);
    assert.notEqual(index, -1, 'legacy route retained for explicit fail-closed response: ' + route);
    const window = server.slice(index, index + 1800);
    assert.match(window, /authProviderGate\(\)/, route);
  }
});

test('control-plane login UI exposes only the email/password form', () => {
  assert.match(html, /id="loginEmail"/);
  assert.match(html, /id="loginPassword"/);
  assert.doesNotMatch(html, /id="otpLogin"/);
  assert.doesNotMatch(html, /id="oidcLogin"/);
  assert.match(browser, /function initializeOidc\(\)/);
  assert.match(browser, /providerPanel\.hidden = true/);
  assert.match(browser, /otpPanel\.hidden = true/);
});
