'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const server = fs.readFileSync(path.join(root, 'src/server.js'), 'utf8');
const security = require('../src/security');
const html = fs.readFileSync(path.join(root, 'web/control-plane.html'), 'utf8');
const client = fs.readFileSync(path.join(root, 'web/control-plane.js'), 'utf8');

test('authentication remains local email/password for every legacy deployment mode', () => {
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

test('legacy OIDC public config is disabled and does not advertise providers', () => {
  const start = server.indexOf("if (req.method === 'GET' && url.pathname === '/api/v1/auth/oidc/config')");
  const end = server.indexOf("if (req.method === 'POST' && url.pathname === '/api/v1/auth/oidc/exchange')", start);
  assert.ok(start >= 0 && end > start);
  const route = server.slice(start, end);
  assert.match(route, /enabled: false, reason: 'AUTH_MODE_OIDC_REQUIRED'/);
  assert.match(route, /authProviderGate\(\)/);
  const closedGate = route.indexOf("if (!['oidc', 'hybrid'].includes(authMode))");
  const providerPayload = route.indexOf('providers: [');
  assert.ok(closedGate >= 0 && providerPayload > closedGate,
    'provider metadata may exist only behind the fail-closed local-auth gate');
});

test('all legacy OIDC entry, callback and exchange routes fail closed', () => {
  const routes = [
    "/api/v1/auth/oidc/mobile-start",
    "/api/v1/auth/oidc/mobile-exchange",
    "/api/v1/auth/oidc/start",
    "/api/v1/auth/oidc/callback",
    "/api/v1/auth/oidc/exchange"
  ];
  for (const route of routes) {
    const index = server.indexOf("url.pathname === '" + route + "'");
    assert.notEqual(index, -1, 'legacy route must remain explicitly guarded: ' + route);
    const window = server.slice(Math.max(0, index - 240), index + 1800);
    assert.match(window, /authProviderGate\(\)/, route);
    assert.match(window, /AUTH_MODE_OIDC_REQUIRED/, route);
  }
});

test('OIDC callback rejects stale provider callbacks before consuming state or issuing sessions', () => {
  const start = server.indexOf("if (req.method === 'GET' && url.pathname === '/api/v1/auth/oidc/callback')");
  const end = server.indexOf("if (req.method === 'GET' && url.pathname === '/api/v1/auth/oidc/config')", start);
  assert.ok(start >= 0 && end > start);
  const callback = server.slice(start, end);
  const disabledGate = callback.indexOf("authProviderGate() === 'local'");
  const callbackWork = callback.indexOf('const code =');
  assert.ok(disabledGate >= 0 && callbackWork > disabledGate,
    'legacy callback must reject before reading authorization code or consuming state');
});

test('control plane exposes only the email/password login and no OTP or provider initiation', () => {
  assert.match(html, /id="loginForm"/);
  assert.match(html, /id="loginEmail"/);
  assert.match(html, /id="loginPassword"/);
  assert.doesNotMatch(html, /data-oidc-provider|id="oidcLogin"|id="otpLogin"|otpRequestBtn|otpVerifyBtn/);
  assert.match(client, /function initializeOidc\(\)[\s\S]*?providerPanel\.hidden = true/);
  assert.match(client, /function initializeOidc\(\)[\s\S]*?return 'local'/);
  assert.doesNotMatch(client, /startOidcLogin|oidcMobileStart|otp\/request|otp\/verify/);
});

test('password login remains active and OTP login endpoints remain disabled', () => {
  assert.match(server, /store\.loginAsync\(b\.email, b\.password, b\.organizationId\)/);
  assert.match(server, /OTP_LOGIN_DISABLED/);
  assert.match(server, /EMAIL_PASSWORD_ONLY_AUTH/);
  assert.ok(!server.includes("require('./email-login-otp')"));
});

test('Resend remains available for independent notifications and is not used for login codes', () => {
  const notifications = fs.readFileSync(path.join(root, 'src/adapters/notifications.js'), 'utf8');
  assert.ok(server.includes("require('./adapters/notifications').sendEmail"));
  assert.match(notifications, /provider === 'resend'/);
  assert.match(notifications, /RESEND_API_KEY/);
  const login = server.slice(server.indexOf("if (req.method === 'POST' && (url.pathname === '/api/v1/auth/login'"), server.indexOf("if (req.method === 'POST' && url.pathname === '/api/v1/auth/logout')"));
  assert.doesNotMatch(login, /createEmailOtp|otp\.issue|otp\.consume/);
});
