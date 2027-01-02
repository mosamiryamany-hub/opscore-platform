'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const policy = require('../src/production-api-route-acceptance-policy');
const productionRouteCollector = require('../scripts/collect-production-api-route-acceptance');

const inventoryBytes = fs.readFileSync(path.join(__dirname, '..', 'docs', 'API_INVENTORY.json'));
const inventory = JSON.parse(inventoryBytes.toString('utf8'));
const NOW = new Date('2026-11-21T00:00:00.000Z');
const COMMIT = 'a'.repeat(40);
const UNKNOWN = { statusCode: 404, responseCode: 'NOT_FOUND' };

function passingObservation(route) {
  const contract = policy.probeContractForRoute(route);
  const output = {
    probeContract: contract.id,
    contentType: 'application/json; charset=utf-8',
    statusCode: 401,
    responseCode: 'UNAUTHENTICATED',
    bodyAssertion: false
  };
  if (contract.kind === 'public') {
    output.statusCode = 200;
    output.responseCode = null;
  } else if (contract.id === 'oidc-callback-without-state') {
    output.statusCode = 303;
    output.responseCode = null;
    output.oidcCallbackFailClosed = true;
  } else if (contract.id === 'otp-config-disabled') {
    output.statusCode = 200;
    output.responseCode = null;
    output.otpDisabled = true;
  } else if (contract.id === 'otp-login-disabled') {
    output.statusCode = 410;
    output.responseCode = 'OTP_LOGIN_DISABLED';
  } else if (contract.id === 'oidc-config-disabled-or-safe') {
    output.statusCode = 200;
    output.responseCode = null;
    output.oidcConfigSafe = true;
  } else if (contract.id === 'logout-without-session-noop' || contract.id === 'customer-cookie-logout-no-session-noop') {
    output.statusCode = 200;
    output.responseCode = null;
    output.bodyAssertion = true;
  } else {
    output.statusCode = contract.statusCodes[0];
    output.responseCode = contract.responseCodes[0] || null;
  }
  return output;
}

function passingRows() {
  return inventory.routes.map((route, index) => ({
    method: route.method,
    route: route.route,
    path: policy.materializeRoutePath(route.route, COMMIT, index),
    auth: route.auth,
    probeContract: policy.probeContractForRoute(route).id,
    ...passingObservation(route),
    testedAt: NOW.toISOString(),
    verdict: 'PASS',
    reason: null
  }));
}

function passingFlowCoverage() {
  return {
    status: 'PASS',
    testedFlows: policy.BUSINESS_FLOW_INVENTORY.length,
    inventoryFlowCount: policy.BUSINESS_FLOW_INVENTORY.length,
    passed: policy.BUSINESS_FLOW_INVENTORY.length,
    failed: 0,
    businessFlowInventorySha256: policy.businessFlowInventorySha256(),
    flows: policy.BUSINESS_FLOW_INVENTORY.map(flow => ({
      id: flow.id,
      status: 'PASS',
      routeKeys: flow.routeKeys,
      tenantAStatus: 'PASS',
      tenantBStatus: 'PASS',
      crossTenantDenialStatus: 'PASS',
      cleanupStatus: 'PASS',
      signedRouteEvidenceSha256: 'b'.repeat(64),
      candidateFixtureEvidenceSha256: 'c'.repeat(64),
      ...(flow.id === 'same-tenant-asset-event-lifecycle'
        ? { sessionIsolationEvidenceSha256: 'd'.repeat(64) }
        : {})
    }))
  };
}

function passingEvidence() {
  return {
    schemaVersion: 'opscore.api-route-acceptance.v2',
    engine: 'postgres',
    environment: 'production',
    verificationScope: 'PRODUCTION_POSTGRESQL_HTTP_FULL_ROUTE_AND_BUSINESS_FLOW_INVENTORY',
    status: 'PASS',
    testedAt: NOW.toISOString(),
    commitSha: COMMIT,
    pipelineId: '44850000000',
    deploymentId: 'dpl_ProductionRoute123',
    databaseName: 'opscore_acceptance',
    databaseBranchId: 'br-proud-salad-bcshhdap',
    inventorySha256: crypto.createHash('sha256').update(inventoryBytes).digest('hex'),
    testedRoutes: inventory.routes.length,
    inventoryRouteCount: inventory.routes.length,
    passed: inventory.routes.length,
    failed: 0,
    unknownRouteProbe: {
      path: policy.buildUnknownRoutePath(COMMIT),
      statusCode: UNKNOWN.statusCode,
      responseCode: UNKNOWN.responseCode
    },
    routes: passingRows(),
    businessFlowCoverage: passingFlowCoverage()
  };
}

test('source-derived Production route plan is exact, unique, and safe for all scoped writes', () => {
  const plan = policy.buildRouteProbePlan(inventory);
  assert.equal(plan.length, 477, 'source-derived inventory includes the verified map geocode route');
  assert.equal(inventory.routeCount, 477);
  assert.equal(new Set(plan.map(row => row.key)).size, inventory.routes.length);
  assert.equal(Object.keys(policy.SAFE_SCOPED_ROUTE_PROBES).length, 39);
  const geocode = plan.find(row => row.key === 'GET /api/v1/map/geocode');
  assert.ok(geocode, 'map geocoding is included in the production route inventory');
  assert.equal(geocode.auth, 'required');
  assert.equal(geocode.contract.kind, 'required');
  const bootstrap = plan.find(row => row.key === 'POST /api/v1/auth/bootstrap');
  assert.ok(bootstrap);
  assert.equal(bootstrap.contract.body, null, 'production bootstrap is never given a payload');
  for (const row of plan.filter(item => item.auth === 'public/scoped' && item.method !== 'GET')) {
    assert.ok(row.contract, 'every scoped write has a route-specific safe probe');
  }
});

test('all regex and parameter routes materialize to deterministic safe paths', () => {
  const plan = policy.buildRouteProbePlan(inventory);
  for (let index = 0; index < plan.length; index += 1) {
    const pathname = policy.materializeRoutePath(plan[index].route, COMMIT, index);
    assert.ok(pathname.startsWith('/api/') || pathname === '/metrics');
    assert.doesNotMatch(pathname, /[()[\]{}\\]/);
  }
  assert.equal(
    policy.materializeRoutePath('/api/v1/contact-center/conversations/([A-Za-z0-9_-]+)', COMMIT, 0),
    '/api/v1/contact-center/conversations/opscore-probe-aaaaaaaaaaaa-1'
  );
  assert.equal(
    policy.materializeRoutePath('/api/v1/evidence-uploads/{id}/chunks/(\\d+)', COMMIT, 1),
    '/api/v1/evidence-uploads/opscore-probe-aaaaaaaaaaaa-2/chunks/1'
  );
});

test('route plan fails closed on inventory count drift and duplicate entries', () => {
  assert.throws(() => policy.buildRouteProbePlan({ routeCount: 393, routes: inventory.routes.slice(0, 393) }), /COUNT_MISMATCH/);
  const duplicate = { routeCount: inventory.routes.length, routes: inventory.routes.slice(0, inventory.routes.length - 1).concat(inventory.routes[0]) };
  assert.throws(() => policy.buildRouteProbePlan(duplicate), /DUPLICATE_INVENTORY_ROUTE/);
});

test('anonymous auth probes require actual denial and reject route-missing responses', () => {
  const route = inventory.routes.find(row => row.auth === 'required');
  assert.ok(route);
  const good = {
    ...passingObservation(route),
    probeContract: 'anonymous-auth-boundary',
    statusCode: 401,
    responseCode: 'UNAUTHENTICATED'
  };
  assert.deepEqual(policy.evaluateRouteObservation(route, good, UNKNOWN), { ok: true, reason: null });
  assert.equal(policy.evaluateRouteObservation(route, { ...good, statusCode: 200 }, UNKNOWN).ok, false);
  assert.equal(policy.evaluateRouteObservation(route, { ...good, statusCode: 404, responseCode: 'NOT_FOUND' }, UNKNOWN).ok, false);
  assert.equal(policy.evaluateRouteObservation(route, { ...good, statusCode: 429 }, UNKNOWN).reason, 'HTTP_RATE_LIMITED');
});

test('metrics route is either authenticated or explicitly disabled, never anonymously readable', () => {
  const route = inventory.routes.find(row => row.route === '/metrics');
  assert.ok(route);
  const contract = policy.probeContractForRoute(route);
  assert.equal(contract.id, 'metrics-auth-or-explicitly-disabled');
  assert.deepEqual(
    policy.evaluateRouteObservation(route, {
      probeContract: contract.id,
      statusCode: 401,
      responseCode: 'UNAUTHENTICATED'
    }, UNKNOWN),
    { ok: true, reason: null }
  );
  assert.deepEqual(
    policy.evaluateRouteObservation(route, {
      probeContract: contract.id,
      statusCode: 404,
      responseCode: 'METRICS_NOT_CONFIGURED'
    }, UNKNOWN),
    { ok: true, reason: null }
  );
  assert.equal(policy.evaluateRouteObservation(route, {
    probeContract: contract.id,
    statusCode: 200,
    responseCode: null
  }, UNKNOWN).ok, false);
  assert.equal(policy.evaluateRouteObservation(route, {
    probeContract: contract.id,
    statusCode: 404,
    responseCode: 'NOT_FOUND'
  }, UNKNOWN).ok, false);
});

test('public routes require a live JSON success and no unknown-route marker', () => {
  const route = inventory.routes.find(row => row.auth === 'public');
  assert.ok(route);
  const good = { ...passingObservation(route), probeContract: 'public-json-read' };
  assert.deepEqual(policy.evaluateRouteObservation(route, good, UNKNOWN), { ok: true, reason: null });
  assert.equal(policy.evaluateRouteObservation(route, { ...good, statusCode: 404 }, UNKNOWN).ok, false);
  assert.equal(policy.evaluateRouteObservation(route, { ...good, contentType: 'text/plain' }, UNKNOWN).ok, false);
});

test('only the three SSO-protected public verification routes accept JSON 401', () => {
  for (const routePath of [
    '/api/verify/database',
    '/api/verify/database-security',
    '/api/verify/deployment'
  ]) {
    const route = inventory.routes.find(row => row.route === routePath);
    assert.ok(route);
    assert.deepEqual(policy.evaluateRouteObservation(route, {
      probeContract: 'public-json-read',
      contentType: 'application/json; charset=utf-8',
      statusCode: 401,
      responseCode: 'UNAUTHENTICATED'
    }, UNKNOWN), { ok: true, reason: null });
  }
  const health = inventory.routes.find(row => row.route === '/api/health');
  assert.equal(policy.evaluateRouteObservation(health, {
    probeContract: 'public-json-read', contentType: 'application/json',
    statusCode: 401, responseCode: 'UNAUTHENTICATED'
  }, UNKNOWN).reason, 'PUBLIC_JSON_ROUTE_NOT_AVAILABLE');
});

test('required routes accept numeric response codes only when status is contract-allowed', () => {
  const route = inventory.routes.find(row => row.auth === 'required');
  const contract = policy.probeContractForRoute(route);
  const statusCode = contract.statusCodes[0];
  assert.deepEqual(policy.evaluateRouteObservation(route, {
    probeContract: contract.id, statusCode, responseCode: String(statusCode)
  }, UNKNOWN), { ok: true, reason: null });
  assert.equal(policy.evaluateRouteObservation(route, {
    probeContract: contract.id, statusCode: 200, responseCode: '200'
  }, UNKNOWN).reason, 'HTTP_STATUS_OUTSIDE_SAFE_CONTRACT');
});

test('scoped write probes require their exact no-token guard rather than arbitrary 4xx', () => {
  const route = inventory.routes.find(row => row.route === '/api/v1/auth/bootstrap');
  const contract = policy.probeContractForRoute(route);
  assert.equal(contract.body, null);
  const good = {
    probeContract: contract.id,
    statusCode: 404,
    responseCode: 'BOOTSTRAP_CLI_REQUIRED',
    bodyAssertion: false
  };
  assert.deepEqual(policy.evaluateRouteObservation(route, good, UNKNOWN), { ok: true, reason: null });
  assert.equal(policy.evaluateRouteObservation(route, { ...good, responseCode: 'NOT_FOUND' }, UNKNOWN).ok, false);
});


test('OIDC callback anonymous probe accepts only the generic fail-closed redirect with state-cookie clearing', () => {
  const route = inventory.routes.find(row => row.method === 'GET' && row.route === '/api/v1/auth/oidc/callback');
  assert.ok(route);
  const good = passingObservation(route);
  assert.deepEqual(policy.evaluateRouteObservation(route, good, UNKNOWN), { ok: true, reason: null });
  assert.equal(policy.evaluateRouteObservation(route, { ...good, oidcCallbackFailClosed: false }, UNKNOWN).reason,
    'OIDC_CALLBACK_DID_NOT_FAIL_CLOSED_WITH_STATE_COOKIE_CLEAR');
  assert.equal(policy.evaluateRouteObservation(route, { ...good, statusCode: 400 }, UNKNOWN).ok, false);
  assert.equal(policy.evaluateRouteObservation(route, { ...good, statusCode: 303, responseCode: 'OIDC_STATE_COOKIE_MISSING' }, UNKNOWN).ok, false);
});

test('OIDC config anonymous probe accepts explicit disabled or safely configured public metadata only', () => {
  const route = inventory.routes.find(row => row.method === 'GET' && row.route === '/api/v1/auth/oidc/config');
  assert.ok(route);
  const disabled = { probeContract: 'oidc-config-disabled-or-safe', statusCode: 200, responseCode: null, oidcConfigSafe: true };
  assert.deepEqual(policy.evaluateRouteObservation(route, disabled, UNKNOWN), { ok: true, reason: null });
  const configured = { ...disabled, oidcConfigSafe: true };
  assert.deepEqual(policy.evaluateRouteObservation(route, configured, UNKNOWN), { ok: true, reason: null });
  assert.equal(policy.evaluateRouteObservation(route, { ...disabled, oidcConfigSafe: false }, UNKNOWN).reason,
    'OIDC_CONFIG_NOT_SAFE');
  assert.equal(policy.evaluateRouteObservation(route, { ...disabled, statusCode: 400 }, UNKNOWN).ok, false);
});

test('full evidence accepts exactly the complete real route inventory and exact flow inventory', () => {
  const evidence = passingEvidence();
  const result = policy.validateProductionApiRouteAcceptanceEvidence(
    evidence, inventory, inventoryBytes, NOW
  );
  assert.equal(result.valid, true);
  assert.equal(result.routesValid, true);
  assert.equal(result.flowsValid, true);
});

test('full evidence rejects missing, duplicate, stale, and changed-inventory route results', () => {
  const evidence = passingEvidence();
  const missing = { ...evidence, routes: evidence.routes.slice(1) };
  assert.equal(policy.validateProductionApiRouteAcceptanceEvidence(missing, inventory, inventoryBytes, NOW).valid, false);

  const duplicate = { ...evidence, routes: evidence.routes.slice(0, 393).concat(evidence.routes[0]) };
  assert.equal(policy.validateProductionApiRouteAcceptanceEvidence(duplicate, inventory, inventoryBytes, NOW).valid, false);

  const staleRows = evidence.routes.map(row => ({ ...row, testedAt: '2026-11-20T00:00:00.000Z' }));
  const stale = { ...evidence, routes: staleRows, testedAt: '2026-11-20T00:00:00.000Z' };
  assert.equal(policy.validateProductionApiRouteAcceptanceEvidence(stale, inventory, inventoryBytes, NOW).valid, false);

  const changedHash = { ...evidence, inventorySha256: 'e'.repeat(64) };
  assert.equal(policy.validateProductionApiRouteAcceptanceEvidence(changedHash, inventory, inventoryBytes, NOW).valid, false);
});

test('business flow evidence rejects omitted flows, changed route sets, and missing tenant denials', () => {
  const good = passingFlowCoverage();
  assert.equal(policy.validateBusinessFlowCoverage(good).valid, true);

  const missing = { ...good, flows: good.flows.slice(0, 2) };
  assert.equal(policy.validateBusinessFlowCoverage(missing).valid, false);

  const changed = {
    ...good,
    flows: good.flows.map(row => row.id === 'same-tenant-customer-lifecycle'
      ? { ...row, routeKeys: ['GET /api/v1/customers'] }
      : row)
  };
  assert.equal(policy.validateBusinessFlowCoverage(changed).valid, false);

  const noCrossTenant = {
    ...good,
    flows: good.flows.map(row => row.id === 'same-tenant-work-order-lifecycle'
      ? { ...row, crossTenantDenialStatus: 'NOT_VERIFIED' }
      : row)
  };
  assert.equal(policy.validateBusinessFlowCoverage(noCrossTenant).valid, false);
});

test('self-scheduling anonymous probes accept only the route-specific invalid-token boundary', () => {
  for (const [method, routePath] of [
    ['POST', '/api/v1/portal/self-scheduling/{id}/book'],
    ['GET', '/api/v1/portal/self-scheduling/{id}/candidates']
  ]) {
    const route = inventory.routes.find(row => row.method === method && row.route === routePath);
    assert.ok(route);
    const contract = policy.probeContractForRoute(route);
    assert.equal(contract.id, 'customer-cookie-self-scheduling-token-required');
    assert.deepEqual(policy.evaluateRouteObservation(route, {
      probeContract: contract.id, statusCode: 401, responseCode: 'SELF_SCHEDULE_TOKEN_INVALID'
    }, UNKNOWN), { ok: true, reason: null });
    assert.equal(policy.evaluateRouteObservation(route, {
      probeContract: contract.id, statusCode: 401, responseCode: 'SOME_OTHER_ERROR'
    }, UNKNOWN).ok, false);
  }
});

test('portal logout is explicitly classified as a safe no-token no-op', () => {
  const route = inventory.routes.find(row => row.method === 'POST' && row.route === '/api/v1/portal/logout');
  assert.ok(route);
  assert.equal(route.auth, 'customer-cookie');
  const contract = policy.probeContractForRoute(route);
  assert.equal(contract.id, 'customer-cookie-logout-no-session-noop');
  assert.deepEqual(contract.statusCodes, [200]);
  assert.deepEqual(policy.evaluateRouteObservation(route, {
    probeContract: contract.id,
    statusCode: 200,
    responseCode: null,
    bodyAssertion: true
  }, UNKNOWN), { ok: true, reason: null });
});

test('portal appointment read accepts the authentication boundary denial only for itself', () => {
  const read = inventory.routes.find(row => row.method === 'GET' && row.route === '/api/v1/portal/appointments/{id}');
  assert.ok(read);
  assert.equal(read.auth, 'customer-cookie');
  const contract = policy.probeContractForRoute(read);
  assert.equal(contract.id, 'customer-cookie-session-required');
  assert.deepEqual(contract.statusCodes, [401]);
  assert.deepEqual(contract.responseCodes.slice().sort(), ['PORTAL_TOKEN_INVALID', 'UNAUTHENTICATED']);
  assert.deepEqual(
    policy.evaluateRouteObservation(read, {
      probeContract: contract.id,
      contentType: 'application/json; charset=utf-8',
      statusCode: 401,
      responseCode: 'UNAUTHENTICATED',
      bodyAssertion: false
    }, UNKNOWN),
    { ok: true, reason: null }
  );
  assert.deepEqual(
    policy.evaluateRouteObservation(read, {
      probeContract: contract.id,
      statusCode: 401,
      responseCode: 'PORTAL_TOKEN_INVALID'
    }, UNKNOWN),
    { ok: true, reason: null }
  );
  assert.equal(policy.evaluateRouteObservation(read, {
    probeContract: contract.id, statusCode: 403, responseCode: 'UNAUTHENTICATED'
  }, UNKNOWN).ok, false);
  assert.equal(policy.evaluateRouteObservation(read, {
    probeContract: contract.id, statusCode: 503, responseCode: 'UNAUTHENTICATED'
  }, UNKNOWN).reason, 'HTTP_SERVER_ERROR');
  assert.equal(policy.evaluateRouteObservation(read, {
    probeContract: contract.id, statusCode: 401, responseCode: 'NOT_FOUND'
  }, UNKNOWN).ok, false);
});

test('the portal appointment exception is route-local and never widens sibling scoped contracts', () => {
  // Customer-cookie portal routes share the session-required contract and may
  // return UNAUTHENTICATED. True public/scoped portal routes must not inherit that.
  // Only portal exchange remains public/scoped; other portal routes are customer-cookie.
  const exchange = inventory.routes.find(row => row.method === 'POST' && row.route === '/api/v1/portal/exchange');
  assert.ok(exchange);
  assert.equal(exchange.auth, 'public/scoped');
  const scoped = policy.probeContractForRoute(exchange);
  assert.equal(scoped.responseCodes.includes('UNAUTHENTICATED'), false, 'exchange must not accept UNAUTHENTICATED');
  assert.equal(
    policy.evaluateRouteObservation(exchange, {
      probeContract: scoped.id, statusCode: 401, responseCode: 'UNAUTHENTICATED'
    }, UNKNOWN).ok,
    false,
    'exchange must stay outside the customer-cookie session denial'
  );
  for (const key of [
    'PATCH /api/v1/portal/appointments/{id}',
    'POST /api/v1/portal/self-scheduling/{id}/book'
  ]) {
    const [method, route] = key.split(' ');
    const sibling = inventory.routes.find(row => row.method === method && row.route === route);
    assert.ok(sibling, key + ' must exist in the inventory');
    assert.equal(sibling.auth, 'customer-cookie', key);
    assert.equal(policy.probeContractForRoute(sibling).id, method === 'POST' && route.includes('/self-scheduling/')
      ? 'customer-cookie-self-scheduling-token-required'
      : 'customer-cookie-session-required');
  }
  const required = inventory.routes.find(row => row.auth === 'required');
  assert.ok(required);
  assert.equal(policy.probeContractForRoute(required).id, 'anonymous-auth-boundary');
  const stripe = inventory.routes.find(row => row.method === 'POST' && row.route === '/api/v1/billing/stripe/webhook');
  assert.ok(stripe);
  const contract = policy.probeContractForRoute(stripe);
  assert.equal(contract.id, 'stripe-webhook-rejects-unsigned-events-or-explicitly-disables-provider');
  assert.deepEqual(policy.evaluateRouteObservation(stripe, {
    probeContract: contract.id, statusCode: 409, responseCode: 'PAYMENT_PROVIDER_DISABLED'
  }, UNKNOWN), { ok: true, reason: null });
  assert.deepEqual(policy.evaluateRouteObservation(stripe, {
    probeContract: contract.id, statusCode: 400, responseCode: 'STRIPE_SIGNATURE_INVALID'
  }, UNKNOWN), { ok: true, reason: null });
  assert.equal(policy.evaluateRouteObservation(stripe, {
    probeContract: contract.id, statusCode: 503, responseCode: 'STRIPE_WEBHOOK_NOT_CONFIGURED'
  }, UNKNOWN).reason, 'HTTP_SERVER_ERROR', 'provider failures must remain failures');
});


test('OTP config evidence is derived from the actual password-only response and persisted safely', async () => {
  const response = await productionRouteCollector.requestJson(
    async () => new Response(JSON.stringify({
      enabled: false,
      mode: 'local',
      reason: 'EMAIL_PASSWORD_ONLY_AUTH'
    }), { status: 200, headers: { 'content-type': 'application/json; charset=utf-8' } }),
    'https://opscore.example/api/v1/auth/otp/config',
    'GET',
    null,
    {}
  );
  assert.equal(response.statusCode, 200);
  assert.equal(response.otpDisabled, true);

  const unsafe = await productionRouteCollector.requestJson(
    async () => new Response(JSON.stringify({
      enabled: false,
      mode: 'external',
      reason: 'EMAIL_PASSWORD_ONLY_AUTH'
    }), { status: 200, headers: { 'content-type': 'application/json; charset=utf-8' } }),
    'https://opscore.example/api/v1/auth/otp/config',
    'GET',
    null,
    {}
  );
  assert.equal(unsafe.otpDisabled, false);
});

test('portal billing config is inventoried as a customer-session route, matching its handler', () => {
  const route = inventory.routes.find(row =>
    row.method === 'GET' && row.route === '/api/v1/portal/billing/config'
  );
  assert.ok(route);
  assert.equal(route.auth, 'customer-cookie');
  const contract = policy.probeContractForRoute(route);
  assert.equal(contract.id, 'customer-cookie-session-required');
  assert.deepEqual(policy.evaluateRouteObservation(route, {
    probeContract: contract.id,
    statusCode: 401,
    responseCode: 'PORTAL_TOKEN_INVALID'
  }, UNKNOWN), { ok: true, reason: null });
  assert.equal(policy.evaluateRouteObservation(route, {
    probeContract: contract.id,
    statusCode: 200,
    responseCode: null
  }, UNKNOWN).ok, false);
});
