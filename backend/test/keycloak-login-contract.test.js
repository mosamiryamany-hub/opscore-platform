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

test('OIDC public config is explicitly disabled while preserving a stable response contract', () => {
  const config = server.slice(server.indexOf("if (req.method === 'GET' && url.pathname === '/api/v1/auth/oidc/config')"), server.indexOf("if (req.method === 'POST' && url.pathname === '/api/v1/auth/oidc/exchange')"));
  assert.match(config, /enabled: false, reason: 'AUTH_MODE_OIDC_REQUIRED'/);
  assert.match(config, /authMode = authProviderGate\(\)/);
  assert.match(security, /return 'local'/);
});

test('control plane contains only email and password controls', () => {
  assert.match(html, /id="loginForm"/);
  assert.match(html, /name="email"/);
  assert.match(html, /name="password"/);
  assert.doesNotMatch(html, /data-oidc-provider|id="otpLogin"|otpRequestBtn|otpVerifyBtn|id="createAccount"/);
  assert.doesNotMatch(client, /startOidcLogin|oidcMobileStart|otp\/request|otp\/verify/);
  assert.match(client, /function initializeOidc\(\)[\s\S]*?loginForm'\)\.hidden = false/);
});

test('legacy AUTH_MODE values cannot enable external identity sign-in or OTP login', () => {
  const gate = security.slice(security.indexOf('function authProviderGate()'), security.indexOf('module.exports'));
  assert.match(gate, /return 'local'/);
  assert.doesNotMatch(gate, /process\.env\.AUTH_MODE|oidcIssuerConfig\(\)/);
  assert.match(server, /OTP_LOGIN_DISABLED/);
  assert.match(server, /EMAIL_PASSWORD_ONLY_AUTH/);
  assert.match(server, /enabled: false, mode: 'local'/);
});

test('web and native OIDC endpoints are guarded by the password-only auth gate', () => {
  assert.match(server, /!\['oidc', 'hybrid'\]\.includes\(authProviderGate\(\)\)/);
  assert.match(server, /authProviderGate\(\) !== 'oidc'/);
  assert.match(server, /AUTH_MODE_OIDC_REQUIRED/);
});

test('password login and owner notification behavior remain active', () => {
  assert.match(server, /store\.loginAsync\(b\.email, b\.password, b\.organizationId\)/);
  assert.match(server, /notifyOwnerOfSuccessfulLogin\(\{ email: out\.user\?\.email \|\| b\.email, provider: 'password', origin: 'web' \}\)/);
  assert.match(server, /Notification delivery is best-effort and must never invalidate a valid session/);
});

test('Resend remains a generic notification provider and is not part of login-code generation', () => {
  const notifications = fs.readFileSync(path.join(root, 'src/adapters/notifications.js'), 'utf8');
  assert.match(notifications, /provider === 'resend'/);
  assert.match(notifications, /RESEND_API_KEY/);
  const passwordRoute = server.slice(server.indexOf("if (req.method === 'POST' && (url.pathname === '/api/v1/auth/login'"), server.indexOf("if (req.method === 'POST' && url.pathname === '/api/v1/auth/logout')"));
  assert.doesNotMatch(passwordRoute, /createEmailOtp|otp\.issue|otp\.consume/);
});

test('email self-signup and all external-provider controls are absent from the sign-in screen', () => {
  assert.doesNotMatch(html, /id="createAccount"|data-oidc-provider|id="otpLogin"/);
  assert.doesNotMatch(client, /startOidcLogin\('email', 'signup'\)/);
});
