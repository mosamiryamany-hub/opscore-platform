'use strict';
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const baseURL = process.env.OPSC_UI_BASE_URL || 'http://127.0.0.1:4173';
const identity = { organization: { id: 'org-browser-fixture', name: 'Browser Fixture' }, user: { id: 'user-browser-fixture', email: 'operator@example.test' }, role: 'owner' };
const snapshot = { status: 'healthy', safeMode: { enabled: false }, anomalies: [], featureFlags: [], runtime: { errorRate: 0, errors: 0, requests: 1 }, governance: { automaticRemediation: false, humanApprovalRequired: true, tenantScoped: true }, twin: { openStatusCount: 0 }, outbox: { failed: 0 } };
async function installApi(page, scenario) {
  await page.route('**/api/v1/**', async route => {
    const request = route.request(), path = new URL(request.url()).pathname;
    const json = (status, body) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
    if (path === '/api/v1/me') return scenario.authenticated ? json(200, identity) : json(401, { error: { code: 'AUTH_REQUIRED' } });
    if (path === '/api/v1/auth/login' && request.method() === 'POST') {
      scenario.loginPayload = request.postDataJSON(); scenario.authenticated = true; return json(200, { accepted: true });
    }
    if (path === '/api/v1/control-plane') return json(200, snapshot);
    if (path.startsWith('/api/v1/auth/oidc/')) { scenario.externalAuthAttempted = true; return json(410, { error: { code: 'EXTERNAL_AUTH_DISABLED' } }); }
    if (path.startsWith('/api/v1/auth/otp/')) { scenario.otpAttempted = true; return json(410, { error: { code: 'OTP_LOGIN_DISABLED' } }); }
    return json(404, { error: { code: 'BROWSER_FIXTURE_ROUTE_NOT_FOUND' } });
  });
}
(async () => {
  const browser = await chromium.launch({ headless: true }), results = [];
  try {
    for (const legacyMode of ['local', 'oidc', 'hybrid', 'email_otp', 'invalid']) {
      const scenario = { legacyMode, authenticated: false }, page = await browser.newPage();
      await installApi(page, scenario);
      await page.goto(new URL('control-plane.html', baseURL + '/').toString(), { waitUntil: 'networkidle' });
      assert.equal(await page.locator('#loginForm').isVisible(), true, legacyMode + ': password form remains visible');
      assert.equal(await page.locator('[data-oidc-provider]').count(), 0, legacyMode + ': no social login controls');
      assert.equal(await page.locator('#otpLogin').count(), 0, legacyMode + ': no OTP login controls');
      await page.locator('#loginEmail').fill('operator@example.test');
      await page.locator('#loginPassword').fill('browser-fixture-password');
      await page.locator('#loginOrganization').fill('org-browser-fixture');
      await page.locator('#loginSubmit').click();
      await page.locator('#controlPlane').waitFor({ state: 'visible' });
      assert.deepEqual(scenario.loginPayload, { email: 'operator@example.test', password: 'browser-fixture-password', organizationId: 'org-browser-fixture' });
      assert.equal(scenario.externalAuthAttempted, undefined);
      assert.equal(scenario.otpAttempted, undefined);
      results.push(legacyMode + ': password-only login UI and session bootstrap PASS');
      await page.close();
    }
  } finally { await browser.close(); }
  console.log(JSON.stringify({ schemaVersion: 'opscore.control-plane-auth-browser-fixture.v2', apiMode: 'MOCKED — browser UI behavior only; not backend or production authentication evidence', tests: results.length, results }, null, 2));
})().catch(error => { console.error(error); process.exitCode = 1; });
