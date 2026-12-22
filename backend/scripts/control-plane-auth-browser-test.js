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

    // OIDC mode: never expose the local password form.
    {
      const scenario = { mode: 'oidc', authenticated: false };
      const page = await browser.newPage();
      await installApi(page, scenario);
      await page.goto(new URL('control-plane.html', baseURL + '/').toString(), { waitUntil: 'networkidle' });
      assert.equal(await page.locator('#loginForm').isVisible(), false, 'local password form is hidden in OIDC mode');
      assert.equal(await page.locator('#oidcLogin').isVisible(), true, 'OIDC providers are visible in OIDC mode');
      results.push('oidc-mode-hides-local-password-form: PASS');
      await page.close();
    }

    // Unknown/unavailable configuration: fail closed.
    {
      const scenario = { mode: 'local', authenticated: false, configUnavailable: true };
      const page = await browser.newPage();
      await installApi(page, scenario);
      await page.goto(new URL('control-plane.html', baseURL + '/').toString(), { waitUntil: 'networkidle' });
      assert.equal(await page.locator('#loginForm').isVisible(), false, 'local password form stays hidden when auth mode is indeterminate');
      assert.equal(await page.locator('#oidcLogin').isVisible(), true, 'unavailable identity state remains visible');
      assert.match(await page.locator('#oidcMessage').textContent(), /Local password login is disabled until the server confirms local authentication mode/);
      results.push('indeterminate-config-fails-closed: PASS');
      await page.close();
    }

    // Server-side mode changes between bootstrap and submit: refresh the auth mode.
    {
      const scenario = { mode: 'local', authenticated: false, modeSwitchOnLogin: true };
      const page = await browser.newPage();
      await installApi(page, scenario);
      await page.goto(new URL('control-plane.html', baseURL + '/').toString(), { waitUntil: 'networkidle' });
      assert.equal(await page.locator('#loginForm').isVisible(), true);
      await page.locator('#loginEmail').fill('operator@example.test');
      await page.locator('#loginPassword').fill('browser-fixture-password');
      await page.locator('#loginSubmit').click();
      await page.locator('#oidcLogin').waitFor({ state: 'visible' });
      assert.equal(await page.locator('#loginForm').isVisible(), false, 'server mode switch re-hides local password form');
      assert.match(await page.locator('#loginMessage').textContent(), /Authentication mode changed on the server/);
      results.push('local-to-oidc-mode-switch-refreshes-ui: PASS');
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
