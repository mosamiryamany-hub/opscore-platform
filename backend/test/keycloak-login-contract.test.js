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

test('Every OIDC session issuance is behind the appropriate explicit approval gate', () => {
  const loginCalls = [...server.matchAll(/store\.loginOidc\(/g)];
  assert.equal(loginCalls.length, 4, 'web callback, tenant signup, mobile exchange and OIDC exchange are the only OIDC session issuers');
  const signupCall = server.indexOf('store.loginOidc(verifiedIdentity, provisioned.organization_id)');
  const provisionGate = server.indexOf('tenantJoinRequests.provision({ db: store.db, token: tenantResumeToken, identity: verifiedIdentity })');
  assert.ok(provisionGate >= 0 && provisionGate < signupCall);
  for (const match of loginCalls) {
    const prefix = server.slice(Math.max(0, match.index - 520), match.index);
    if (match.index === signupCall) assert.match(prefix, /tenantJoinRequests\.provision/);
    else assert.match(prefix, /issueSession:\s*\(\)\s*=>\s*$/, 'existing OIDC sessions remain behind owner approval');
  }
  assert.equal((server.match(/ownerApprovalLogin\.consume\(/g) || []).length, 3);
  assert.match(server, /ownerApprovalLogin\.createRequest\(/);
  assert.match(server, /__Host-opscore_oidc_resume=/);
  assert.match(client, /owner_approval_required/);
});

test('Organization signup is tenant-scoped and cannot create membership before approval', () => {
  assert.match(server, /organizationId: intent === 'signup' \? organizationId : null/);
  assert.match(server, /pending\.intent === 'signup'/);
  assert.match(server, /tenantJoinRequests\.createRequest\(/);
  assert.match(server, /tenantJoinRequests\.provision\(/);
  assert.match(server, /__Host-opscore_tenant_join_resume=/);
  const migration = fs.readFileSync(path.join(root, 'sql/postgres/126_tenant_self_signup_approval.sql'), 'utf8');
  assert.match(migration, /opscore_security\.opscore_tenant_join_request_provision/);
  assert.match(migration, /status='approved'/);
  assert.match(server, /'member'/);
  assert.match(migration, /status='approved'/);
  assert.match(migration, /status='consumed'/);
  assert.match(server, /TENANT_JOIN_IDENTITY_MISMATCH/);
  assert.match(client, /signupOrganization/);
  assert.match(client, /organizationId/);
  assert.match(html, /Organization code \(organization ID\)/);
  assert.match(server, /tenant-join-approval/);
});

test('Organization approval requires a persisted owner/admin session in the exact requesting tenant', () => {
  const route = server.slice(server.indexOf("req.method === 'POST' && url.pathname === '/api/v1/auth/tenant-join-approval'"),
    server.indexOf("url.pathname === '/api/v1/auth/owner-approval' && req.method === 'GET'"));
  assert.match(route, /const principal = ctx\(req\)/);
  assert.match(route, /!principal\.sessionId/);
  assert.match(route, /!\['owner','admin'\]\.includes\(String\(principal\.role/);
  assert.match(route, /request\.organizationId\) !== String\(principal\.organizationId/);
  assert.match(route, /decidedBy: principal\.user\?\.email/);
});
test('Tenant join approval notifications are sent individually to organization admins', () => {
  assert.match(server, /Promise\.allSettled\(approvers\.map\(to => require\('\.\/adapters\/notifications'\)\.sendEmail\(/);
  assert.match(server, /tenantJoinRequests\.expireRequest\(\{ db: store\.db, requestId: request\.id \}\)/);
  assert.doesNotMatch(server, /sendEmail\(\{\s*to:\s*approvers/);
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
  assert.match(endpoint, /authProviderGate\(\) !== 'oidc'/);
  assert.match(endpoint, /enabled: false, reason: 'AUTH_MODE_OIDC_REQUIRED'/);
  assert.match(client, /config\.reason === 'AUTH_MODE_OIDC_REQUIRED'/);
  assert.match(client, /oidcPanel\.hidden = true/);
  assert.match(client, /\$\('loginForm'\)\.hidden = false/);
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
  assert.match(client, /startOidcLogin\('email', 'signup', organizationId\)/);
  assert.match(html, /id=\"signupOrganization\"/);
  assert.match(server, /intent === 'signup'/);
  assert.match(server, /providerHintParams\.screen_hint = 'signup'/);
  assert.match(server, /new Set\(\['google', 'github', 'microsoft', 'apple', 'facebook', 'email'\]\)/);
});
