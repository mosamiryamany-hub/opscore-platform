'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const server = fs.readFileSync(path.join(root, 'src/server.js'), 'utf8');
const security = require('../src/security');
const notifications = fs.readFileSync(path.join(root, 'src/adapters/notifications.js'), 'utf8');

test('authentication remains local email/password for every legacy deployment mode', () => {
  const original = process.env.AUTH_MODE;
  try {
    for (const mode of ['local', 'email_otp', 'oidc', 'hybrid', 'google', 'sso', 'invalid']) {
      process.env.AUTH_MODE = mode;
      assert.equal(security.authProviderGate(), 'local', mode);
    }
  } finally {
    if (original === undefined) delete process.env.AUTH_MODE;
    else process.env.AUTH_MODE = original;
  }
});

test('OTP login request and verification endpoints are disabled with no session issuance', () => {
  const start = server.indexOf("if (req.method === 'POST' && url.pathname === '/api/v1/auth/otp/request')");
  const end = server.indexOf("if (req.method === 'POST' && (url.pathname === '/api/v1/auth/login'", start);
  assert.ok(start >= 0 && end > start);
  const routes = server.slice(start, end);
  assert.equal((routes.match(/OTP_LOGIN_DISABLED/g) || []).length, 2);
  assert.match(routes, /status[^\n]*410|json\(res, 410/);
  assert.match(routes, /enabled: false, mode: 'local', reason: 'EMAIL_PASSWORD_ONLY_AUTH'/);
  assert.doesNotMatch(routes, /getEmailOtp|\.issue\(|\.consume\(|loginWithVerifiedEmail/);
  assert.doesNotMatch(server, /require\(['"]\.\/email-login-otp['"]\)/);
  assert.doesNotMatch(server, /notifySendEmail/);
});

test('all legacy OIDC entry, callback and exchange routes fail closed in local-only mode', () => {
  const routes = [
    '/api/v1/auth/oidc/mobile-start',
    '/api/v1/auth/oidc/mobile-exchange',
    '/api/v1/auth/oidc/start',
    '/api/v1/auth/oidc/callback',
    '/api/v1/auth/oidc/config',
    '/api/v1/auth/oidc/exchange'
  ];
  for (const route of routes) {
    const index = server.indexOf("url.pathname === '" + route + "'");
    assert.notEqual(index, -1, 'legacy route remains explicitly guarded: ' + route);
    const window = server.slice(index, index + 1800);
    assert.match(window, /authProviderGate\(\)/, route);
  }
});

test('email and password login remains active and does not issue OTP sessions', () => {
  const start = server.indexOf("if (req.method === 'POST' && (url.pathname === '/api/v1/auth/login'");
  const end = server.indexOf("if (req.method === 'POST' && url.pathname === '/api/v1/auth/logout')", start);
  assert.ok(start >= 0 && end > start);
  const login = server.slice(start, end);
  assert.match(login, /store\.loginAsync\(b\.email, b\.password, b\.organizationId\)/);
  assert.doesNotMatch(login, /getEmailOtp|otp\.issue|otp\.consume|loginWithVerifiedEmail/);
});

test('Resend remains available for independent notification integrations', () => {
  assert.match(notifications, /RESEND_API_KEY/);
  assert.match(notifications, /provider === 'resend'/);
  assert.match(server, /require\('\.\/adapters\/notifications'\)\.sendEmail/);
});
