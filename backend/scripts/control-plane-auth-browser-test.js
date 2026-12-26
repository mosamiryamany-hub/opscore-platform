'use strict';

const assert = require('node:assert/strict');
const { chromium } = require('playwright');

const baseURL = process.env.OPSC_UI_BASE_URL || 'http://127.0.0.1:4173';
const identity = {
  organization: { id: 'org-browser-fixture', name: 'Browser Fixture' },
  user: { id: 'user-browser-fixture', email: 'operator@example.test' },
  role: 'owner'
};
const snapshot = {
  status: 'healthy',
  safeMode: { enabled: false },
  anomalies: [],
  featureFlags: [],
  runtime: { errorRate: 0, errors: 0, requests: 1 },
  governance: { automaticRemediation: false, humanApprovalRequired: true, tenantScoped: true },
  twin: { openStatusCount: 0 },
  outbox: { failed: 0 }
};

async function installApi(page, scenario) {
  await page.route('**/api/v1/**', async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    const json = (status, body) => route.fulfill({
      status,
      contentType: 'application/json',
      body: JSON.stringify(body)
    });

    if (path === '/api/v1/auth/oidc/config') {
      if (scenario.configUnavailable) return json(503, { error: { code: 'IDENTITY_CONFIG_UNAVAILABLE' } });
      return json(200, scenario.mode === 'oidc'
        ? { enabled: true, issuer: 'https://identity.example.test', clientId: 'browser-fixture' }
        : { enabled: false, reason: 'AUTH_MODE_OIDC_REQUIRED' });
    }
    if (path === '/api/v1/me') {
      return scenario.authenticated ? json(200, identity) : json(401, { error: { code: 'AUTH_REQUIRED' } });
    }
    if (path === '/api/v1/auth/login' && request.method() === 'POST') {
      scenario.loginPayload = request.postDataJSON();
      if (scenario.modeSwitchOnLogin) {
        scenario.mode = 'oidc';
        return json(403, { error: { code: 'OIDC_LOCAL_LOGIN_FORBIDDEN' } });
      }
      if (scenario.mode !== 'local') return json(403, { error: { code: 'OIDC_LOCAL_LOGIN_FORBIDDEN' } });
      scenario.authenticated = true;
      return json(200, { accepted: true });
    }
    if (path === '/api/v1/control-plane') return json(200, snapshot);
    return json(404, { error: { code: 'BROWSER_FIXTURE_ROUTE_NOT_FOUND' } });
  });
}

(async () => {
  const browser = await chromium.launch({ headless: true });
  const results = [];
  try {
    // Explicit local mode: the local form must be visible, and a mocked successful
    // login must move the UI into its authenticated state.
    {
      const scenario = { mode: 'local', authenticated: false };
      const page = await browser.newPage();
      await installApi(page, scenario);
      await page.goto(new URL('control-plane.html', baseURL + '/').toString(), { waitUntil: 'networkidle' });
      assert.equal(await page.locator('#loginForm').isVisible(), true, 'local password form is visible in explicit local mode');
      assert.equal(await page.locator('#oidcLogin').isVisible(), false, 'OIDC providers are hidden in explicit local mode');
      await page.locator('#loginEmail').fill('operator@example.test');
      await page.locator('#loginPassword').fill('browser-fixture-password');
      await page.locator('#loginOrganization').fill('org-browser-fixture');
      await page.locator('#loginSubmit').click();
      await page.locator('#controlPlane').waitFor({ state: 'visible' });
      assert.equal(await page.locator('#loginPanel').isVisible(), false, 'login panel closes after authenticated session bootstrap');
      assert.equal(await page.locator('#identityLabel').textContent(), 'Browser Fixture · operator@example.test · owner');
      assert.deepEqual(scenario.loginPayload, {
        email: 'operator@example.test',
        password: 'browser-fixture-password',
        organizationId: 'org-browser-fixture'
      });
      results.push('local-mode-visible-and-mocked-login-session-bootstrap: PASS');
      await page.close();
    }

    // Approved policy: even when the server reports an OIDC/idP configuration,
    // the web login screen offers email + password only and never switches to SSO or OTP.
    {
      const scenario = { mode: 'oidc', authenticated: false };
      const page = await browser.newPage();
      await installApi(page, scenario);
      await page.goto(new URL('control-plane.html', baseURL + '/').toString(), { waitUntil: 'networkidle' });
      assert.equal(await page.locator('#loginForm').isVisible(), true, 'password form stays visible when an identity provider is configured');
      assert.equal(await page.locator('#oidcLogin').isVisible(), false, 'OIDC providers are never offered');
      assert.equal(await page.locator('#otpLogin').isVisible(), false, 'OTP panel is never offered');
      results.push('password-only-policy-ignores-idp-configuration: PASS');
      await page.close();
    }

    // Identity configuration unavailable: the approved policy does not depend on
    // an IdP, so the password form must remain visible and SSO/OTP stay hidden.
    {
      const scenario = { mode: 'local', authenticated: false, configUnavailable: true };
      const page = await browser.newPage();
      await installApi(page, scenario);
      await page.goto(new URL('control-plane.html', baseURL + '/').toString(), { waitUntil: 'networkidle' });
      assert.equal(await page.locator('#loginForm').isVisible(), true, 'password form stays visible when identity configuration is unavailable');
      assert.equal(await page.locator('#oidcLogin').isVisible(), false, 'SSO panel stays hidden when identity configuration is unavailable');
      assert.equal(await page.locator('#otpLogin').isVisible(), false, 'OTP panel stays hidden when identity configuration is unavailable');
      results.push('password-only-policy-independent-of-idp-config: PASS');
      await page.close();
    }

    // Server-side mode changes between bootstrap and submit: the UI must not
    // reveal an SSO surface (policy forbids OIDC/SSO login on the web screen) and
    // must keep the password form visible while reporting the server decision.
    {
      const scenario = { mode: 'local', authenticated: false, modeSwitchOnLogin: true };
      const page = await browser.newPage();
      await installApi(page, scenario);
      await page.goto(new URL('control-plane.html', baseURL + '/').toString(), { waitUntil: 'networkidle' });
      assert.equal(await page.locator('#loginForm').isVisible(), true);
      await page.locator('#loginEmail').fill('operator@example.test');
      await page.locator('#loginPassword').fill('browser-fixture-password');
      await page.locator('#loginSubmit').click();
      await page.waitForFunction(() => /Authentication mode changed on the server/.test(document.getElementById('loginMessage').textContent || ''), null, { timeout: 8000 });
      assert.equal(await page.locator('#loginForm').isVisible(), true, 'password form stays visible after a server-mode change');
      assert.equal(await page.locator('#oidcLogin').isVisible(), false, 'SSO panel stays hidden after a server-mode change');
      assert.equal(await page.locator('#otpLogin').isVisible(), false, 'OTP panel stays hidden after a server-mode change');
      results.push('server-mode-change-reports-without-exposing-sso: PASS');
      await page.close();
    }
  } finally {
    await browser.close();
  }
  console.log(JSON.stringify({
    schemaVersion: 'opscore.control-plane-auth-browser-fixture.v1',
    apiMode: 'MOCKED — browser UI behavior only; not backend or production authentication evidence',
    tests: results.length,
    results
  }, null, 2));
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
