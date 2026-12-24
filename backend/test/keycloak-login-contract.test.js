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
  assert.match(server, /clientId, providers:/);
  assert.match(server, /OWNER_APPROVAL_EMAIL_NOT_CONFIGURED/);
  assert.match(server, /providerStatus\(\)\.email/);
  assert.match(client, /Owner approval email is not configured yet/);
});

test('Production OIDC config acceptance matches the public config contract', () => {
  const collector = fs.readFileSync(path.join(root, 'scripts', 'collect-production-api-route-acceptance.js'), 'utf8');
  assert.match(collector, /'apple', 'facebook'/);
  assert.match(collector, /typeof payload\.signupEnabled === 'boolean'/);
  assert.match(collector, /'signupEnabled'\]\.includes\(key\)/);
  assert.match(server, /OIDC_PROVIDER_UNSUPPORTED: \[400,'OIDC_PROVIDER_UNSUPPORTED'\]/);
});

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

test('Control Plane exposes the four supported Keycloak broker entry points', () => {
  for (const provider of ['google', 'github', 'microsoft', 'apple', 'facebook']) {
    assert.match(html, new RegExp('data-oidc-provider="' + provider + '"'));
  }
  assert.match(client, /window\.location\.assign\('\/api\/v1\/auth\/oidc\/start/);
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

test('Local password mode is selected only by the explicit server AUTH_MODE response', () => {
  const endpoint = server.slice(
    server.indexOf("if (req.method === 'GET' && url.pathname === '/api/v1/auth/oidc/config')"),
    server.indexOf("if (req.method === 'POST' && url.pathname === '/api/v1/auth/oidc/exchange')")
  );
  assert.match(endpoint, /!\['oidc', 'hybrid'\]\.includes\(authMode\)/);
  assert.match(endpoint, /enabled: false, reason: 'AUTH_MODE_OIDC_REQUIRED'/);
  assert.match(client, /config\.reason === 'AUTH_MODE_OIDC_REQUIRED'/);
  assert.match(client, /oidcPanel\.hidden = true/);
  assert.match(client, /\$\('loginForm'\)\.hidden = false/);
});

test('Email OTP controls are inside the visible login gate and validate the address before requesting a code', () => {
  const gateStart = html.indexOf('id="loginPanel"');
  const gateEnd = html.indexOf('</section>', gateStart);
  const otpStart = html.indexOf('id="otpLogin"');
  assert.ok(gateStart >= 0 && gateEnd > gateStart, 'login gate must exist');
  assert.ok(otpStart > gateStart && otpStart < gateEnd, 'OTP controls must render inside the login gate, not after the page footer');
  assert.match(html, /emailInput\.reportValidity\(\)/);
  assert.match(html, /OTP_EMAIL_DELIVERY_FAILED/);
});

test('Hybrid mode enables web Auth0 and email OTP together without enabling web passwords or native OIDC', () => {
  assert.match(security, /!\['local','oidc','email_otp','hybrid'\]\.includes\(mode\)/);
  assert.match(security, /mode === 'oidc' \|\| mode === 'hybrid'/);
  const webStart = server.slice(server.indexOf("if (req.method === 'GET' && url.pathname === '/api/v1/auth/oidc/start')"), server.indexOf("if (req.method === 'GET' && url.pathname === '/api/v1/auth/oidc/callback')"));
  const webCallback = server.slice(server.indexOf("if (req.method === 'GET' && url.pathname === '/api/v1/auth/oidc/callback')"), server.indexOf("if (req.method === 'GET' && url.pathname === '/api/v1/auth/oidc/config')"));
  const mobileStart = server.slice(server.indexOf("if (req.method === 'GET' && url.pathname === '/api/v1/auth/oidc/mobile-start')"), server.indexOf("if (req.method === 'POST' && url.pathname === '/api/v1/auth/oidc/mobile-exchange')"));
  assert.match(webStart, /!\['oidc', 'hybrid'\]\.includes\(authProviderGate\(\)\)/);
  assert.match(webCallback, /!\['oidc', 'hybrid'\]\.includes\(authProviderGate\(\)\)/);
  assert.match(mobileStart, /authProviderGate\(\) !== 'oidc'/);
  const webConfig = server.slice(server.indexOf("if (req.method === 'GET' && url.pathname === '/api/v1/auth/oidc/config')"), server.indexOf("if (req.method === 'POST' && url.pathname === '/api/v1/auth/oidc/exchange')"));
  assert.match(webConfig, /const authMode = authProviderGate\(\)/);
  assert.match(webConfig, /if \(authMode === 'oidc'\)/);
  assert.ok(server.includes("if (authMode === 'oidc') return fail(res, Object.assign(new Error('OIDC_LOCAL_LOGIN_FORBIDDEN')"));
  // Hybrid allows password + OTP + SSO; only pure oidc blocks local password login.
  assert.ok(!server.includes("authMode === 'hybrid' && url.pathname === '/api/v1/auth/login'"));
  assert.match(server, /authMode === 'local' \|\| authMode === 'email_otp' \|\| authMode === 'hybrid'/);
  assert.match(server, /mode: 'unavailable'/);
  assert.match(html, /id="otpLogin"/);
  assert.match(html, /if \(!box \|\| !cfg\.enabled\) return/);
  assert.match(client, /if \(config\.enabled\)/);
  assert.match(client, /oidcPanel\.hidden = false/);
});

test('OIDC mode and indeterminate configuration fail closed without exposing password login', () => {
  assert.match(client, /if \(config\.enabled\)/);
  assert.match(client, /showOidcUnavailable\(/);
  assert.match(client, /Local password login remains disabled while OIDC mode is selected/);
  assert.match(client, /Local password login is disabled until the server confirms local authentication mode/);
  assert.match(client, /if \(error\.message === 'OIDC_LOCAL_LOGIN_FORBIDDEN'\)/);
  assert.match(client, /await initializeOidc\(\)/);
});

test('Login bootstrap resolves auth mode before checking the existing session', () => {
  assert.match(client, /await initializeOidc\(\);\s*await establishSession\(\);/);
  assert.match(client, /typeof response\.enabled !== 'boolean'/);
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

test('Email signup uses the same protected OIDC callback and Auth0 signup hint', () => {
  assert.match(html, /id="createAccount"/);
  assert.match(client, /startOidcLogin\('email', 'signup'\)/);
  assert.match(server, /intent === 'signup'/);
  assert.match(server, /providerHintParams\.screen_hint = 'signup'/);
  assert.match(server, /new Set\(\['google', 'github', 'microsoft', 'apple', 'facebook', 'email'\]\)/);
});
