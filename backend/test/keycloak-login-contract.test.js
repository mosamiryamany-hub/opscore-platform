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

test('Authorization start uses allowlisted broker aliases and S256 PKCE', () => {
  assert.match(server, /providers = new Set\(\['google', 'github', 'microsoft', 'apple', 'facebook', 'email'\]\)/);
  assert.match(server, /code_challenge_method: 'S256'/);
  assert.match(server, /kc_idp_hint: provider/);
  assert.match(server, /OIDC_CLIENT_SECRET/);
  assert.match(server, /OIDC_REDIRECT_URI/);
});

test('Auth0 web adapter uses configured connection names and never sends Keycloak broker hints', () => {
  const webStart = server.slice(
    server.indexOf("if (req.method === 'GET' && url.pathname === '/api/v1/auth/oidc/start')"),
    server.indexOf("if (req.method === 'GET' && url.pathname === '/api/v1/auth/oidc/callback')")
  );
  assert.match(webStart, /OIDC_PROVIDER_TYPE[\s\S]*auth0/);
  assert.match(webStart, /OIDC_PROVIDER_CONNECTIONS_JSON/);
  assert.match(webStart, /providerHintParams\.connection = connection/);
  assert.match(webStart, /delete providerHintParams\.kc_idp_hint/);
  assert.match(webStart, /OIDC_PROVIDER_CONNECTION_NOT_CONFIGURED/);
  assert.match(webStart, /code_challenge_method: 'S256'/);
});

test('Callback binds state to an HttpOnly signed cookie and validates nonce server-side', () => {
  assert.match(server, /__Host-opscore_oidc_state=/);
  assert.match(server, /crypto\.createHmac\('sha256', stateSecret\)/);
  assert.match(server, /crypto\.timingSafeEqual\(actual, expected\)/);
  assert.match(server, /pending\.state !== returnedState/);
  assert.match(server, /verifyOidcIdToken\(tokenPayload\.id_token, pending\.nonce\)/);
  assert.match(server, /__Host-opscore_session=.*HttpOnly; Secure; Path=\/; SameSite=Strict/);
});

test('Every OIDC session issuance is behind the owner approval consume gate', () => {
  const loginCalls = [...server.matchAll(/store\.loginOidc\(/g)];
  assert.equal(loginCalls.length, 3, 'web callback, mobile exchange and OIDC exchange are the only OIDC session issuers');
  for (const match of loginCalls) {
    const prefix = server.slice(Math.max(0, match.index - 180), match.index);
    assert.match(prefix, /issueSession:\s*\(\)\s*=>\s*$/, 'session issuance must be passed only as a gated callback');
  }
  assert.equal((server.match(/ownerApprovalLogin\.consume\(/g) || []).length, 3);
  assert.match(server, /ownerApprovalLogin\.createRequest\(/);
  assert.match(server, /sendEmail\(/);
  assert.match(server, /delivery\.status !== 'accepted'/);
  assert.match(server, /APPROVAL_EMAIL_DELIVERY_FAILED/);
  assert.match(server, /url\.pathname === '\/api\/v1\/auth\/owner-approval' && req\.method === 'GET'/);
  assert.match(server, /url\.pathname === '\/api\/v1\/auth\/owner-approval' && req\.method === 'POST'/);
  assert.match(server, /ownerApprovalLogin\.decide\(/);
  assert.match(server, /owner-approval#token=/);
  assert.ok(!server.includes('owner-approval?token='));
  assert.match(server, /URLSearchParams\(location\.hash\.slice\(1\)\)/);
  assert.match(server, /history\.replaceState\(null, '', location\.pathname\)/);
  assert.match(server, /decision === 'view'/);
  assert.match(server, /__Host-opscore_oidc_resume=/);
  assert.ok(server.includes("parseCookies(req)['__Host-opscore_oidc_resume']"));
  assert.match(client, /owner_approval_required/);
  assert.match(client, /owner_approval_pending/);
  assert.match(server, /approvalRequired: true/);
});

test('Browser performs only same-origin requests and stores no provider tokens', () => {
  assert.match(client, /request\('\/api\/v1\/auth\/oidc\/config'/);
  assert.doesNotMatch(client, /localStorage\.(setItem|getItem)\([^)]*(token|id_token)/i);
  assert.doesNotMatch(client, /fetch\([^)]*token_endpoint/);
});

test('OIDC ID tokens require iat and validate azp whenever the claim is present', () => {
  assert.match(security, /payload\.azp !== undefined && payload\.azp !== expectedAudience/);
  assert.match(security, /audiences\.length > 1 && payload\.azp !== expectedAudience/);
  assert.match(security, /typeof payload\.exp !== 'number'/);
  assert.match(security, /typeof payload\.iat !== 'number'/);
  assert.match(security, /typeof payload\.sub !== 'string'/);
  assert.match(security, /audiences\.every\(value => typeof value === 'string'/);
});

test('OIDC account linking requires the IdP email_verified claim to be the boolean true', () => {
  assert.match(security, /typeof payload\.email !== 'string'/);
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
  assert.match(server, /signMobileOidcState\(/);
  assert.match(server, /verifyMobileOidcState\(/);
  assert.match(server, /token: out\.token/);
});

test('Successful web sign-ins notify the owner without allowing email failure to invalidate sessions', () => {
  assert.match(server, /async function notifyOwnerOfSuccessfulLogin/);
  assert.match(server, /OPSC_IDENTITY_OWNER_EMAIL/);
  assert.match(server, /\[OpsCore\] Successful sign-in/);
  assert.match(server, /auth\.login\.success_notification_failed/);
  assert.match(server, /Notification delivery is best-effort and must never invalidate a valid session/);
  assert.match(server, /notifyOwnerOfSuccessfulLogin\(\{ email: verifiedIdentity\.email, provider: verifiedIdentity\.provider, origin: 'web' \}\)/);
  assert.match(server, /notifyOwnerOfSuccessfulLogin\(\{ email: out\.user\?\.email \|\| b\.email, provider: 'password', origin: 'web' \}\)/);
});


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
