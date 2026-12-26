'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');

const policy = require('../src/signed-tenant-context-policy');
const server = fs.readFileSync(path.join(__dirname, '..', 'src', 'server.js'), 'utf8');

const apiInventory = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'docs', 'API_INVENTORY.json'), 'utf8'));

const signedTenantRouteManifest = JSON.parse(fs.readFileSync(
  path.join(__dirname, '..', 'docs', 'verification', 'SIGNED_TENANT_CONTEXT_ROUTE_MANIFEST.json'), 'utf8'
));

test('signed route evidence policy is derived from actual Preview runtime allowlists', () => {
  const readPostPaths = new Set([
    'POST /api/v1/faults/classify',
    'POST /api/v1/geofences/assert-access',
    'POST /api/v1/geofences/evaluate'
  ]);
  const covered = apiInventory.routes.filter((route) => policy.isSignedTenantContextRouteDefinition(
    route.method,
    route.route,
    route.method === 'GET' || readPostPaths.has(route.method + ' ' + route.route) ? 'read' : 'write'
  ));
  assert.equal(covered.length, 68, '68 route inventory rows must be admitted by the real Preview runtime signed policy');
  assert.equal(policy.isSignedTenantContextRouteDefinition('GET', '/api/v1/assets', 'read'), true);
  assert.equal(policy.isSignedTenantContextRouteDefinition('GET', '/api/v1/customers', 'read'), true);
  assert.equal(policy.isSignedTenantContextRouteDefinition('POST', '/api/v1/faults/classify', 'read'), true);
  assert.equal(policy.isSignedTenantContextRouteDefinition('POST', '/api/v1/geofences/evaluate', 'read'), true);
  assert.equal(policy.isSignedTenantContextRouteDefinition('POST', '/api/v1/customers', 'write'), true);
  assert.equal(policy.isSignedTenantContextRouteDefinition('PATCH', '/api/v1/assets/{id}', 'write'), true);
  assert.equal(policy.isSignedTenantContextRouteDefinition('POST', '/api/v1/technicians/trail', 'write'), true);
  assert.equal(policy.isSignedTenantContextRouteDefinition('GET', '/api/v1/work-orders/{id}/evidence-package', 'read'), false);
  assert.equal(policy.isSignedTenantContextRouteDefinition('POST', '/api/v1/faults/offline-sync', 'write'), false);
  assert.equal(policy.isSignedTenantContextRouteDefinition('GET', '/api/v1/autopilot/decision-memory', 'read'), false);
  const evidenceChunkRoute = apiInventory.routes.find((route) => route.method === 'PUT' && route.route.includes('/evidence-uploads/') && route.route.includes('/chunks/'));
  assert.ok(evidenceChunkRoute, 'the evidence chunk route must exist in the API inventory');
  assert.equal(policy.isSignedTenantContextRouteDefinition('PUT', evidenceChunkRoute.route, 'write'), true);
});


const previewRead = {
  VERCEL_ENV: 'preview',
  OPSC_SIGNED_TENANT_CONTEXT_WORK_ORDERS_ENABLED: 'true'
};
const previewWrite = {
  ...previewRead,
  OPSC_SIGNED_TENANT_CONTEXT_WORK_ORDERS_WRITE_ENABLED: 'true'
};



test('signed route coverage binds to the tested candidate deployment, not the final deployment ID', () => {
  const manifestPath = path.join(__dirname, '..', 'docs', 'verification', 'SIGNED_TENANT_CONTEXT_ROUTE_MANIFEST.json');
  const inventoryPath = path.join(__dirname, '..', 'docs', 'API_INVENTORY.json');
  const temporaryDirectory = fs.mkdtempSync(path.join(os.tmpdir(), 'opscore-signed-route-candidate-binding-'));
  try {
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    const evidencePath = path.join(temporaryDirectory, 'evidence.json');
    fs.writeFileSync(evidencePath, JSON.stringify({
      schemaVersion: 'opscore.signed-tenant-context-production-coverage.v1',
      environment: 'production',
      status: 'PASS',
      databaseName: 'opscore_acceptance',
      expectedRouteCount: 68,
      coveredRouteCount: 68,
      failedRouteCount: 0,
      routeManifestSha256: 'a'.repeat(64),
      routeInventorySha256: 'b'.repeat(64),
      sourceCommitHint: manifest.sourceCommit,
      pipelineId: '123456789',
      parentBranchId: 'br-proud-salad-bcshhdap',
      deploymentId: 'dpl_ProbeCandidate123',
      routes: []
    }));
    const result = require('../src/release-proof').readProductionSignedTenantRouteCoverageEvidence(evidencePath, {
      OPSC_RELEASE_CI_COMMIT: manifest.sourceCommit,
      OPSC_RELEASE_CI_PIPELINE_ID: '123456789',
      OPSC_PRODUCTION_NEON_BRANCH_ID: 'br-proud-salad-bcshhdap',
      OPSC_PRODUCTION_PROBE_DEPLOYMENT_ID: 'dpl_ProbeCandidate123',
      VERCEL_DEPLOYMENT_ID: 'dpl_FinalRelease456'
    }, manifestPath, inventoryPath);
    assert.equal(result.deploymentIdBound, true,
      'the final release must use the candidate deployment ID that received the live route probes');
    assert.equal(result.routeResultsValid, false,
      'candidate identity alone must never substitute for route-level results');
    assert.equal(result.status, 'NOT_VERIFIED');
  } finally {
    fs.rmSync(temporaryDirectory, { recursive: true, force: true });
  }
});

test('68-route source manifest is inventory-bound while Production route evidence remains unverified', () => {
  const manifestPath = path.join(__dirname, '..', 'docs', 'verification', 'SIGNED_TENANT_CONTEXT_ROUTE_MANIFEST.json');
  const inventoryPath = path.join(__dirname, '..', 'docs', 'API_INVENTORY.json');
  const productionEvidencePath = path.join(__dirname, '..', 'docs', 'verification', 'SIGNED_TENANT_CONTEXT_PRODUCTION_COVERAGE.json');
  const embeddedEvidencePath = path.join(__dirname, '..', 'src', 'embedded-evidence', 'SIGNED_TENANT_CONTEXT_PRODUCTION_COVERAGE.json');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const inventoryBytes = fs.readFileSync(inventoryPath);
  const inventoryHash = crypto.createHash('sha256').update(inventoryBytes).digest('hex');

  assert.equal(manifest.schemaVersion, 'opscore.signed-tenant-context-route-manifest.v1');
  assert.equal(manifest.routeCount, 68);
  assert.equal(manifest.routes.length, 68);
  assert.equal(manifest.routeInventorySha256, inventoryHash);
  assert.match(manifest.sourceCommit, /^[a-f0-9]{40}$/);
  assert.equal(new Set(manifest.routes.map((route) => route.method + ' ' + route.path)).size, 68);

  for (const route of manifest.routes) {
    const inventoryRow = apiInventory.routes.find((candidate) => candidate.method === route.method && candidate.route === route.path);
    assert.ok(inventoryRow, route.method + ' ' + route.path + ' must exist in API inventory');
    assert.notEqual(inventoryRow.auth, 'public', route.method + ' ' + route.path + ' must require authentication');
    assert.ok(policy.isSignedTenantContextRouteDefinition(route.method, route.path, route.operation));
  }

  assert.equal(fs.existsSync(productionEvidencePath), false, 'no fabricated Production coverage file may be checked in');
  assert.equal(fs.existsSync(embeddedEvidencePath), false, 'no embedded Production coverage file may be checked in');

  const temporaryDirectory = fs.mkdtempSync(path.join(os.tmpdir(), 'opscore-signed-route-manifest-'));
  try {
    const evidencePath = path.join(temporaryDirectory, 'evidence.json');
    fs.writeFileSync(evidencePath, JSON.stringify({
      schemaVersion: 'opscore.signed-tenant-context-production-coverage.v1',
      sourceCommitHint: manifest.sourceCommit,
      pipelineId: '123456789',
      parentBranchId: 'br-proud-salad-bcshhdap',
      routes: []
    }));
    const { readProductionSignedTenantRouteCoverageEvidence } = require('../src/release-proof');
    const result = readProductionSignedTenantRouteCoverageEvidence(evidencePath, {
      OPSC_RELEASE_CI_COMMIT: manifest.sourceCommit,
      OPSC_RELEASE_CI_PIPELINE_ID: '123456789',
      OPSC_PRODUCTION_NEON_BRANCH_ID: 'br-proud-salad-bcshhdap'
    }, manifestPath, inventoryPath);
    assert.equal(result.manifestBound, true, 'the 68-route manifest must validate against source policy and inventory');
    assert.equal(result.inventoryBound, true);
    assert.equal(result.routeResultsValid, false);
    assert.equal(result.status, 'NOT_VERIFIED', 'a source manifest alone must never certify Production');
  } finally {
    fs.rmSync(temporaryDirectory, { recursive: true, force: true });
  }
});

test('all 39 operational extensions route through the signed read or write transaction wrapper', () => {
  const contracts = [
    ["if (req.method === 'GET' && url.pathname === '/api/v1/customers')", 'sendWorkOrderRead', false],
    ["if (req.method === 'GET' && url.pathname === '/api/v1/sites')", 'sendWorkOrderRead', false],
    ["if (req.method === 'GET' && url.pathname === '/api/v1/appointments')", 'sendWorkOrderRead', false],
    ["const apt = url.pathname.match", 'sendWorkOrderRead', true],
    ["if(req.method==='GET'&&url.pathname==='/api/v1/geofences')", 'sendWorkOrderRead', false],
    ["if (req.method === 'GET' && url.pathname === '/api/v1/technicians')", 'sendWorkOrderRead', false],
    ["if (req.method === 'GET' && url.pathname === '/api/v1/technicians/availability')", 'sendWorkOrderRead', false],
    ["if (req.method === 'GET' && url.pathname === '/api/v1/technicians/skills')", 'sendWorkOrderRead', false],
    ["const gtl=url.pathname.match", 'sendWorkOrderRead', true],
    ["if (req.method === 'GET' && url.pathname === '/api/v1/technicians/trail')", 'sendWorkOrderRead', false],
    ["if (req.method === 'GET' && url.pathname === '/api/v1/technicians/trail.geojson')", 'sendWorkOrderRead', false],
    ["if (req.method === 'GET' && url.pathname === '/api/v1/geofences/role-polygons')", 'sendWorkOrderRead', false],
    ["if (req.method === 'GET' && url.pathname === '/api/v1/map/viewport')", 'sendWorkOrderRead', false],
    ["const csl=url.pathname.match", 'sendWorkOrderRead', true],
    ["if (req.method === 'POST' && url.pathname === '/api/v1/faults/classify')", 'sendWorkOrderRead', false],
    ["if (req.method === 'POST' && url.pathname === '/api/v1/geofences/assert-access')", 'sendWorkOrderRead', false],
    ["if(req.method==='POST'&&url.pathname==='/api/v1/geofences/evaluate')", 'sendWorkOrderRead', false],
    ["if (req.method === 'POST' && url.pathname === '/api/v1/assets')", 'runSignedRouteWrite', false],
    ["const asr = url.pathname.match", 'runSignedRouteWrite', true],
    ["const ae = url.pathname.match", 'runSignedRouteWrite', true],
    ["if (req.method === 'POST' && url.pathname === '/api/v1/customers')", 'runSignedRouteWrite', false],
    ["const cur = url.pathname.match", 'runSignedRouteWrite', true],
    ["const csl=url.pathname.match", 'runSignedRouteWrite', true],
    ["if (req.method === 'POST' && url.pathname === '/api/v1/sites')", 'runSignedRouteWrite', false],
    ["const sir = url.pathname.match", 'runSignedRouteWrite', true],
    ["if (req.method === 'POST' && url.pathname === '/api/v1/faults')", 'runSignedRouteWrite', false],
    ["const ftrans = url.pathname.match", 'runSignedRouteWrite', true],
    ["const funr = url.pathname.match", 'runSignedRouteWrite', true],
    ["if (req.method === 'POST' && url.pathname === '/api/v1/appointments')", 'runSignedRouteWrite', false],
    ["if (apt && req.method === 'PATCH')", 'runSignedRouteWrite', false],
    ["const aw = url.pathname.match", 'runSignedRouteWrite', true],
    ["const apptReschedule = url.pathname.match", 'runSignedRouteWrite', true],
    ["if (req.method === 'POST' && aun)", 'runSignedRouteWrite', false],
    ["if(req.method==='POST'&&url.pathname==='/api/v1/geofences')", 'runSignedRouteWrite', false],
    ["const gta=url.pathname.match", 'runSignedRouteWrite', true],
    ["if(req.method==='POST'&&url.pathname==='/api/v1/geofences/dynamic-events')", 'runSignedRouteWrite', false],
    ["if (req.method === 'POST' && url.pathname === '/api/v1/technicians')", 'runSignedRouteWrite', false],
    ["if (req.method === 'POST' && url.pathname === '/api/v1/technicians/skills')", 'runSignedRouteWrite', false],
    ["if (req.method === 'POST' && url.pathname === '/api/v1/technicians/trail')", 'runSignedRouteWrite', false]
  ];

  const sectionAfter = (anchor, isDynamic) => {
    const start = server.indexOf(anchor);
    assert.notEqual(start, -1, 'missing route source anchor: ' + anchor);
    const next = isDynamic
      ? server.indexOf('\n  const ', start + anchor.length)
      : server.indexOf('\n  if ', start + anchor.length);
    return server.slice(start, next < 0 ? Math.min(server.length, start + 2600) : next);
  };

  assert.equal(contracts.length, 39);
  for (const [anchor, wrapper, isDynamic] of contracts) {
    const section = sectionAfter(anchor, isDynamic);
    assert.ok(section.includes(wrapper), anchor + ' must use ' + wrapper);
  }
});

test('signed work-order GET allowlist remains Preview-only and method-specific', () => {
  assert.equal(policy.signedWorkOrdersReadEnabled({ method: 'GET', url: '/api/v1/work-orders' }, previewRead), true);
  assert.equal(policy.signedWorkOrdersReadEnabled({ method: 'GET', url: '/api/v1/work-orders/wo_123/timeline' }, previewRead), true);
  assert.equal(policy.signedWorkOrdersReadEnabled({ method: 'POST', url: '/api/v1/work-orders/wo_123/timeline' }, previewRead), false);
  assert.equal(policy.signedWorkOrdersReadEnabled(
    { method: 'GET', url: '/api/v1/work-orders' },
    { ...previewRead, VERCEL_ENV: 'production' }
  ), false);
});

test('signed assets list read is exact-path, GET-only, and Preview-only', () => {
  const enabled = {
    VERCEL_ENV: 'preview',
    OPSC_SIGNED_TENANT_CONTEXT_ASSETS_READ_ENABLED: 'true'
  };
  assert.equal(policy.signedAssetsReadEnabled({ method: 'GET', url: '/api/v1/assets' }, enabled), true);
  assert.equal(policy.signedAssetsReadEnabled({ method: 'POST', url: '/api/v1/assets' }, enabled), false);
  assert.equal(policy.signedAssetsReadEnabled({ method: 'GET', url: '/api/v1/assets?limit=10' }, enabled), true);
  assert.equal(policy.signedAssetsReadEnabled({ method: 'GET', url: '/api/v1/assets/ast_123' }, enabled), false);
  assert.equal(policy.signedAssetsReadEnabled(
    { method: 'GET', url: '/api/v1/assets' },
    { ...enabled, VERCEL_ENV: 'production' }
  ), false);
  assert.equal(policy.signedTenantContextRouteError(
    { method: 'GET', url: '/api/v1/assets' },
    { ...enabled, OPSC_REQUIRE_SIGNED_TENANT_CONTEXT: 'true' }
  ), null);
});

test('signed work-order and evidence writes require the separate Preview write flag', () => {
  assert.equal(policy.signedWorkOrdersWriteEnabled({ method: 'POST', url: '/api/v1/work-orders' }, previewRead), false);
  assert.equal(policy.signedWorkOrdersWriteEnabled({ method: 'POST', url: '/api/v1/work-orders' }, previewWrite), true);
  assert.equal(policy.signedWorkOrdersWriteEnabled({ method: 'PATCH', url: '/api/v1/work-orders/wo_123' }, previewWrite), true);
  assert.equal(policy.signedWorkOrdersWriteEnabled({ method: 'PUT', url: '/api/v1/evidence-uploads/up_123/chunks/0' }, previewWrite), true);
  assert.equal(policy.signedWorkOrdersWriteEnabled(
    { method: 'POST', url: '/api/v1/work-orders' },
    { ...previewWrite, VERCEL_ENV: 'production' }
  ), false);
});

test('required signed context blocks routes that do not have a signed request path before unsigned GUC binding', () => {
  const requiredWithoutAutobind = {
    VERCEL_ENV: 'preview',
    OPSC_REQUIRE_SIGNED_TENANT_CONTEXT: 'true',
    OPSC_SIGNED_TENANT_CONTEXT_WORK_ORDERS_ENABLED: 'true',
    OPSC_SIGNED_TENANT_CONTEXT_WORK_ORDERS_WRITE_ENABLED: 'true'
  };
  assert.equal(
    policy.signedTenantContextRouteError({ method: 'GET', url: '/api/v1/assets' }, requiredWithoutAutobind),
    'SIGNED_TENANT_CONTEXT_ROUTE_NOT_ENABLED'
  );
  assert.equal(
    policy.signedTenantContextRouteError({ method: 'GET', url: '/api/v1/work-orders' }, requiredWithoutAutobind),
    null
  );
  assert.equal(
    policy.signedTenantContextRouteError({ method: 'POST', url: '/api/v1/work-orders' }, requiredWithoutAutobind),
    null
  );
});


test('operational signed routes pass the required-context gate only when their Preview policy is enabled', () => {
  const previewRead = {
    VERCEL_ENV: 'preview',
    OPSC_REQUIRE_SIGNED_TENANT_CONTEXT: 'true',
    OPSC_SIGNED_TENANT_CONTEXT_OPERATIONAL_READ_ENABLED: 'true'
  };
  const previewWrite = {
    ...previewRead,
    OPSC_SIGNED_TENANT_CONTEXT_OPERATIONAL_WRITE_ENABLED: 'true'
  };
  assert.equal(policy.signedContextRequested({ method: 'GET', url: '/api/v1/customers' }, previewRead), true);
  assert.equal(policy.signedTenantContextRouteError({ method: 'GET', url: '/api/v1/customers' }, previewRead), null);
  assert.equal(policy.signedContextRequested({ method: 'POST', url: '/api/v1/customers' }, previewWrite), true);
  assert.equal(policy.signedTenantContextRouteError({ method: 'POST', url: '/api/v1/customers' }, previewWrite), null);
  assert.equal(
    policy.signedTenantContextRouteError(
      { method: 'GET', url: '/api/v1/customers' },
      { ...previewRead, OPSC_SIGNED_TENANT_CONTEXT_OPERATIONAL_READ_ENABLED: 'false' }
    ),
    'SIGNED_TENANT_CONTEXT_ROUTE_NOT_ENABLED'
  );
  assert.equal(
    policy.signedTenantContextRouteError(
      { method: 'GET', url: '/api/v1/customers' },
      { ...previewRead, VERCEL_ENV: 'production' }
    ),
    'SIGNED_TENANT_CONTEXT_ROUTE_NOT_ENABLED'
  );
  assert.equal(
    policy.signedTenantContextRouteError(
      { method: 'GET', url: '/api/v1/autopilot/decision-memory' },
      previewWrite
    ),
    'SIGNED_TENANT_CONTEXT_ROUTE_NOT_ENABLED'
  );
});

test('global session autobind works in Preview and in unheld Production when explicitly enabled', () => {
  const enabled = {
    VERCEL_ENV: 'preview',
    OPSC_REQUIRE_SIGNED_TENANT_CONTEXT: 'true',
    OPSC_SIGNED_TENANT_CONTEXT_SESSION_AUTOBIND_ENABLED: 'true'
  };
  assert.equal(policy.signedSessionAutobindEnabled(enabled), true);
  assert.equal(policy.signedTenantContextRouteError({ method: 'GET', url: '/api/v1/assets' }, enabled), null);
  const productionHeld = {
    ...enabled,
    VERCEL_ENV: 'production',
    OPSC_SIGNED_TENANT_CONTEXT_PRODUCTION_ENABLED: 'true',
    OPSC_PRODUCTION_HOLD: 'true'
  };
  assert.equal(policy.signedSessionAutobindEnabled(productionHeld), false);
  const productionOpen = {
    ...enabled,
    VERCEL_ENV: 'production',
    OPSC_SIGNED_TENANT_CONTEXT_PRODUCTION_ENABLED: 'true',
    OPSC_PRODUCTION_HOLD: 'false'
  };
  assert.equal(policy.signedSessionAutobindEnabled(productionOpen), true);
  assert.equal(
    policy.signedTenantContextRouteError({ method: 'GET', url: '/api/v1/me' }, productionOpen),
    null
  );
});

test('server checks the route gate before its signed operation-context fallback', () => {
  const guardAt = server.indexOf('const routeError = signedTenantContextRouteError(req, process.env, signedContextProductionReadiness);');
  const unsignedBindAt = server.indexOf("store.db.setSession({ tenantId: c.organizationId", guardAt);
  assert.ok(guardAt >= 0, 'server must call the signed route guard');
  assert.ok(unsignedBindAt > guardAt, 'signed route guard must run before the purpose-bound operation context');
  assert.match(server, /sessionId: c\.sessionId \|\| '', apiKeyId: c\.apiKeyId \|\| '', accessMode: 'field'/);
  assert.match(server, /SIGNED_TENANT_CONTEXT_ROUTE_NOT_ENABLED/);
  assert.match(server, /if \(signedAssetsReadEnabled\(req, process\.env, signedContextProductionReadiness\)\)\s*\{\s*return runSignedWorkOrdersRead\(req, res, c, \(\) => store\.listAssets\(c\)\);/);
});


const productionRead = {
  VERCEL_ENV: 'production',
  OPSC_PRODUCTION_HOLD: 'false',
  OPSC_RELEASE_VERIFIED: 'true',
  OPSC_SIGNED_TENANT_CONTEXT_PRODUCTION_ENABLED: 'true',
  OPSC_SIGNED_TENANT_CONTEXT_OPERATIONAL_READ_ENABLED: 'true',
  OPSC_SIGNED_TENANT_CONTEXT_OPERATIONAL_WRITE_ENABLED: 'true',
  OPSC_SIGNED_TENANT_CONTEXT_WORK_ORDERS_ENABLED: 'true',
  OPSC_SIGNED_TENANT_CONTEXT_WORK_ORDERS_WRITE_ENABLED: 'true',
  OPSC_SIGNED_TENANT_CONTEXT_ASSETS_READ_ENABLED: 'true',
  OPSC_SIGNED_TENANT_CONTEXT_SESSION_AUTOBIND_ENABLED: 'true',
  OPSC_REQUIRE_SIGNED_TENANT_CONTEXT: 'true'
};
const productionProofReady = Object.freeze({ productionReleaseVerified: true });

test('Production signed context remains disabled when the immutable release proof is absent', () => {
  assert.equal(policy.isSignedContextEnvironment(productionRead), false);
  assert.equal(policy.signedWorkOrdersReadEnabled(
    { method: 'GET', url: '/api/v1/customers' }, productionRead
  ), false);
  assert.equal(policy.signedWorkOrdersWriteEnabled(
    { method: 'POST', url: '/api/v1/customers' }, productionRead
  ), false);
  // Explicit session autobind is allowed on unheld Production even when proof lags.
  assert.equal(policy.signedSessionAutobindEnabled(productionRead), true);
  assert.equal(policy.signedTenantContextRouteError(
    { method: 'GET', url: '/api/v1/customers' }, productionRead
  ), null);
});

test('Production signed context requires the independent Production flag, hold=false, and exact release proof', () => {
  assert.equal(policy.isSignedContextEnvironment(productionRead, productionProofReady), true);
  assert.equal(policy.signedWorkOrdersReadEnabled(
    { method: 'GET', url: '/api/v1/customers' }, productionRead, productionProofReady
  ), true);
  assert.equal(policy.signedWorkOrdersReadEnabled(
    { method: 'GET', url: '/api/v1/work-orders/wo_123/timeline' }, productionRead, productionProofReady
  ), true);
  assert.equal(policy.signedWorkOrdersWriteEnabled(
    { method: 'POST', url: '/api/v1/customers' }, productionRead, productionProofReady
  ), true);
  assert.equal(policy.signedSessionAutobindEnabled(productionRead, productionProofReady), true);
  assert.equal(policy.signedTenantContextRouteError(
    { method: 'GET', url: '/api/v1/customers' }, productionRead, productionProofReady
  ), null);
});

test('Production release-verification switch is independently required', () => {
  const { OPSC_RELEASE_VERIFIED, ...withoutReleaseSwitch } = productionRead;
  assert.equal(policy.isSignedContextEnvironment(withoutReleaseSwitch, productionProofReady), false);
});

test('Production flags cannot override a renewed hold or a missing independent enable switch', () => {
  assert.equal(policy.isSignedContextEnvironment({
    ...productionRead,
    OPSC_PRODUCTION_HOLD: 'true'
  }, productionProofReady), false);
  assert.equal(policy.isSignedContextEnvironment({
    ...productionRead,
    OPSC_SIGNED_TENANT_CONTEXT_PRODUCTION_ENABLED: 'false'
  }, productionProofReady), false);
  assert.equal(policy.isSignedContextEnvironment(productionRead, {
    productionReleaseVerified: false
  }), false);
});

test('server derives Production signed-context readiness from hasVerifiedProductionRelease and passes it to every signed route family', () => {
  assert.match(server, /resolveSignedContextProductionReadiness\(process\.env, \{/);
  assert.match(server, /hasVerifiedProductionRelease,/);
  assert.match(server, /createSelfHostedReleaseProof/);
  assert.match(server, /signedTenantContextRouteError\(req, process\.env, signedContextProductionReadiness\)/);
  assert.match(server, /isSignedContextRequested\(req, process\.env, signedContextProductionReadiness\)/);
  assert.match(server, /signedWorkOrdersReadEnabled\(req, process\.env, signedContextProductionReadiness\)/);
  assert.match(server, /signedWorkOrdersWriteEnabled\(req, process\.env, signedContextProductionReadiness\)/);
  assert.match(server, /signedAssetsReadEnabled\(req, process\.env, signedContextProductionReadiness\)/);
  assert.match(server, /signedSessionAutobindEnabled\(process\.env, signedContextProductionReadiness\)/);
});


const candidateProbeToken = 'a'.repeat(64);
const candidateProbeEnvironment = {
  VERCEL_ENV: 'production',
  OPSC_PRODUCTION_HOLD: 'true',
  OPSC_RELEASE_VERIFIED: 'false',
  OPSC_PRODUCTION_ISOLATION_CERTIFICATION: 'NOT_CERTIFIED',
  OPSC_REQUIRE_SIGNED_TENANT_CONTEXT: 'true',
  OPSC_SIGNED_CONTEXT_CANDIDATE_PROBE_ENABLED: 'true',
  OPSC_SIGNED_CONTEXT_CANDIDATE_PROBE_TOKEN: candidateProbeToken,
};
const candidateProbeReadiness = Object.freeze({ productionReleaseVerified: false });

test('candidate-only signed probe requires the exact per-request token while Production hold stays active', () => {
  const validRead = {
    method: 'GET',
    url: '/api/v1/customers',
    headers: { 'x-opscore-signed-context-probe': candidateProbeToken }
  };
  const validWrite = {
    method: 'POST',
    url: '/api/v1/customers',
    headers: { 'x-opscore-signed-context-probe': candidateProbeToken }
  };
  assert.equal(policy.signedWorkOrdersReadEnabled(validRead, candidateProbeEnvironment, candidateProbeReadiness), true);
  assert.equal(policy.signedWorkOrdersWriteEnabled(validWrite, candidateProbeEnvironment, candidateProbeReadiness), true);
  assert.equal(policy.signedTenantContextRouteError(validRead, candidateProbeEnvironment, candidateProbeReadiness), null);
  assert.equal(policy.signedTenantContextRouteError(validWrite, candidateProbeEnvironment, candidateProbeReadiness), null);
  assert.equal(candidateProbeEnvironment.OPSC_PRODUCTION_HOLD, 'true');
  assert.equal(candidateProbeEnvironment.OPSC_RELEASE_VERIFIED, 'false');
  assert.equal(policy.signedSessionAutobindEnabled(candidateProbeEnvironment, candidateProbeReadiness), false);
});

test('candidate-only signed probe rejects missing, incorrect, malformed and non-route tokens', () => {
  const base = { method: 'GET', url: '/api/v1/customers' };
  assert.equal(policy.signedWorkOrdersReadEnabled(base, candidateProbeEnvironment, candidateProbeReadiness), false);
  assert.equal(policy.signedWorkOrdersReadEnabled({
    ...base, headers: { 'x-opscore-signed-context-probe': 'b'.repeat(64) }
  }, candidateProbeEnvironment, candidateProbeReadiness), false);
  assert.equal(policy.signedWorkOrdersReadEnabled({
    ...base, headers: { 'x-opscore-signed-context-probe': 'not-a-token' }
  }, candidateProbeEnvironment, candidateProbeReadiness), false);
  assert.equal(policy.signedWorkOrdersReadEnabled({
    ...base, url: '/api/v1/autopilot/decision-memory',
    headers: { 'x-opscore-signed-context-probe': candidateProbeToken }
  }, candidateProbeEnvironment, candidateProbeReadiness), false);
  assert.equal(policy.signedTenantContextRouteError(base, candidateProbeEnvironment, candidateProbeReadiness),
    'SIGNED_TENANT_CONTEXT_ROUTE_NOT_ENABLED');
});

test('candidate-only signed probe closes when hold, release, production flag, readiness or global autobind changes', () => {
  const request = {
    method: 'GET',
    url: '/api/v1/customers',
    headers: { 'x-opscore-signed-context-probe': candidateProbeToken }
  };
  for (const changed of [
    { OPSC_PRODUCTION_HOLD: 'false' },
    { OPSC_RELEASE_VERIFIED: 'true' },
    { OPSC_SIGNED_TENANT_CONTEXT_PRODUCTION_ENABLED: 'true' },
    { OPSC_SIGNED_TENANT_CONTEXT_SESSION_AUTOBIND_ENABLED: 'true' },
    { OPSC_REQUIRE_SIGNED_TENANT_CONTEXT: 'false' },
    { VERCEL_ENV: 'development' }
  ]) {
    const env = { ...candidateProbeEnvironment, ...changed };
    assert.equal(policy.signedWorkOrdersReadEnabled(request, env, candidateProbeReadiness), false);
  }
  assert.equal(policy.signedWorkOrdersReadEnabled(
    request, candidateProbeEnvironment, { productionReleaseVerified: true }
  ), false);
});


test('candidate probe enables only approved signed routes without opening global route flags', () => {
  const allowed = [
    [{ method: 'GET', url: '/api/v1/customers' }, 'read'],
    [{ method: 'POST', url: '/api/v1/customers' }, 'write'],
    [{ method: 'GET', url: '/api/v1/work-orders/wo_123/timeline' }, 'read'],
    [{ method: 'POST', url: '/api/v1/work-orders/wo_123/comments' }, 'write'],
    [{ method: 'PUT', url: '/api/v1/evidence-uploads/up_123/chunks/12' }, 'write'],
    [{ method: 'POST', url: '/api/v1/faults/classify' }, 'read'],
    [{ method: 'POST', url: '/api/v1/geofences/assert-access' }, 'read'],
    [{ method: 'GET', url: '/api/v1/assets' }, 'read']
  ];
  for (const [request, operation] of allowed) {
    const withToken = {
      ...request,
      headers: { 'x-opscore-signed-context-probe': candidateProbeToken }
    };
    assert.equal(policy.signedWorkOrdersContextEnabled(withToken, candidateProbeEnvironment, candidateProbeReadiness), true,
      operation + ' candidate route should enter the signed transaction wrapper');
    assert.equal(policy.signedTenantContextRouteError(withToken, candidateProbeEnvironment, candidateProbeReadiness), null);
  }

  assert.equal(candidateProbeEnvironment.OPSC_SIGNED_TENANT_CONTEXT_OPERATIONAL_READ_ENABLED, undefined);
  assert.equal(candidateProbeEnvironment.OPSC_SIGNED_TENANT_CONTEXT_OPERATIONAL_WRITE_ENABLED, undefined);
  assert.equal(candidateProbeEnvironment.OPSC_SIGNED_TENANT_CONTEXT_WORK_ORDERS_ENABLED, undefined);
  assert.equal(candidateProbeEnvironment.OPSC_SIGNED_TENANT_CONTEXT_WORK_ORDERS_WRITE_ENABLED, undefined);
  assert.equal(candidateProbeEnvironment.OPSC_SIGNED_TENANT_CONTEXT_ASSETS_READ_ENABLED, undefined);
  assert.equal(policy.signedSessionAutobindEnabled(candidateProbeEnvironment, candidateProbeReadiness), false);
});

test('binary attachment download gets a separate signed-context exception without joining the 68-route inventory', () => {
  const route = '/api/v1/attachments/attachment_candidate_123';
  const candidateRequest = {
    method: 'GET',
    url: route,
    headers: { 'x-opscore-signed-context-probe': candidateProbeToken }
  };

  // The HOLD exception is deliberately narrower than the 68-route business manifest.
  assert.equal(policy.isSignedTenantContextRouteDefinition('GET', route, 'read'), false);
  assert.equal(signedTenantRouteManifest.routeCount, 68);
  assert.equal(policy.signedContextRequested(candidateRequest, candidateProbeEnvironment, candidateProbeReadiness), true);
  assert.equal(policy.signedTenantContextRouteError(candidateRequest, candidateProbeEnvironment, candidateProbeReadiness), null);

  assert.equal(policy.signedContextRequested(
    { method: 'GET', url: route }, candidateProbeEnvironment, candidateProbeReadiness
  ), false, 'candidate attachment download must require the per-request probe token');
  assert.equal(policy.signedContextRequested(
    { ...candidateRequest, method: 'POST' }, candidateProbeEnvironment, candidateProbeReadiness
  ), false, 'only GET is eligible for the separate attachment exception');
  assert.equal(policy.signedContextRequested(
    { ...candidateRequest, url: route + '/extra' }, candidateProbeEnvironment, candidateProbeReadiness
  ), false, 'the attachment exception must match one exact path segment');

  const releasedProduction = {
    ...candidateProbeEnvironment,
    OPSC_PRODUCTION_HOLD: 'false',
    OPSC_RELEASE_VERIFIED: 'true',
    OPSC_SIGNED_TENANT_CONTEXT_PRODUCTION_ENABLED: 'true'
  };
  assert.equal(policy.signedContextRequested(
    { method: 'GET', url: route }, releasedProduction, { productionReleaseVerified: true }
  ), true, 'released Production must bind attachment reads to signed tenant context too');
});

test('candidate route permission is limited to the actual Preview policy allowlist', () => {
  const unknown = {
    method: 'GET',
    url: '/api/v1/autopilot/decision-memory',
    headers: { 'x-opscore-signed-context-probe': candidateProbeToken }
  };
  const wrongMethod = {
    method: 'POST',
    url: '/api/v1/work-orders/wo_123/timeline',
    headers: { 'x-opscore-signed-context-probe': candidateProbeToken }
  };
  assert.equal(policy.signedWorkOrdersContextEnabled(unknown, candidateProbeEnvironment, candidateProbeReadiness), false);
  assert.equal(policy.signedTenantContextRouteError(unknown, candidateProbeEnvironment, candidateProbeReadiness),
    'SIGNED_TENANT_CONTEXT_ROUTE_NOT_ENABLED');
  assert.equal(policy.signedWorkOrdersContextEnabled(wrongMethod, candidateProbeEnvironment, candidateProbeReadiness), false);
});


test('Production candidate probe allows exactly the approved 68 manifest route/method pairs without global flags', () => {
  const checked = [];
  for (const route of signedTenantRouteManifest.routes) {
    const pathname = String(route.path).split('/').map(segment => {
      if (segment === '{id}') return 'candidate-route-id';
      if (segment.startsWith('(') && segment.includes('d+') && segment.endsWith(')')) return '0';
      return segment;
    }).join('/');
    const request = {
      method: String(route.method).toUpperCase(),
      url: pathname,
      headers: { 'x-opscore-signed-context-probe': candidateProbeToken }
    };
    assert.equal(
      policy.signedWorkOrdersContextEnabled(request, candidateProbeEnvironment, candidateProbeReadiness),
      true,
      'candidate route denied: ' + request.method + ' ' + request.url + ' (' + route.operation + ')'
    );
    assert.equal(
      policy.signedTenantContextRouteError(request, candidateProbeEnvironment, candidateProbeReadiness),
      null,
      'candidate route error: ' + request.method + ' ' + request.url
    );
    checked.push(request.method + ' ' + request.url);
  }
  assert.equal(signedTenantRouteManifest.routeCount, 68);
  assert.equal(checked.length, 68);
});


test('signed read wrapper preserves only known tenant denials after confirmed rollback', () => {
  const start = server.indexOf('function runSignedWorkOrdersRead');
  const end = server.indexOf('function sendWorkOrderRead', start);
  assert.ok(start >= 0 && end > start, 'signed read wrapper must exist');
  const block = server.slice(start, end);
  const rollback = block.indexOf("store.db.exec('ROLLBACK');");
  const confirmed = block.indexOf('rollbackConfirmed = true;', rollback);
  const forbidden = block.indexOf("if (rollbackConfirmed && (error?.code === 'GEO_SCOPE_FORBIDDEN' || error?.message === 'GEO_SCOPE_FORBIDDEN'))");
  const empty = block.indexOf("if (rollbackConfirmed && (error?.code === 'GEO_SCOPE_EMPTY' || error?.message === 'GEO_SCOPE_EMPTY'))");
  assert.ok(block.includes('let rollbackConfirmed = !transactionOpen;'));
  assert.ok(rollback >= 0 && confirmed > rollback, 'rollback must be confirmed after the SQL command');
  assert.ok(forbidden > confirmed, 'GEO_SCOPE_FORBIDDEN cannot be labelled verified until rollback is confirmed');
  assert.ok(empty > confirmed, 'GEO_SCOPE_EMPTY cannot be labelled verified until rollback is confirmed');
  assert.ok(block.includes("json(res, 404, { error: { code: 'NOT_FOUND' } }"));
  assert.ok(block.includes("json(res, 403, { error: { code: 'GEO_SCOPE_FORBIDDEN' } }"));
  assert.ok(block.includes("json(res, 403, { error: { code: 'GEO_SCOPE_EMPTY' } }"));
  assert.ok(block.includes("json(res, 503, { error: { code: 'SIGNED_TENANT_WORK_ORDER_READ_FAILED' } }"),
    'unknown errors must remain fail-closed');
});



test('self-hosted signed tenant context requires an explicit mode, signed release proof and closed autobind', () => {
  const env = {
    OPSC_RELEASE_PROOF_MODE: 'self-hosted',
    OPSC_PRODUCTION_HOLD: 'false',
    OPSC_REQUIRE_SIGNED_TENANT_CONTEXT: 'true',
    OPSC_SIGNED_TENANT_CONTEXT_SELF_HOSTED_ENABLED: 'true',
    OPSC_SIGNED_TENANT_CONTEXT_SESSION_AUTOBIND_ENABLED: 'false'
  };
  const readiness = { productionReleaseVerified: false, selfHostedReleaseVerified: true };
  assert.equal(policy.isSelfHosted(env), true);
  assert.equal(policy.isSignedContextEnvironment(env, readiness), true);
  assert.equal(policy.isSignedContextEnvironment(env, {
    productionReleaseVerified: false, selfHostedReleaseVerified: false
  }), false);
  assert.equal(policy.isSignedContextEnvironment({
    ...env, OPSC_PRODUCTION_HOLD: 'true'
  }, readiness), false);
  assert.equal(policy.isSignedContextEnvironment({
    ...env, OPSC_SIGNED_TENANT_CONTEXT_SELF_HOSTED_ENABLED: 'false'
  }, readiness), false);
  assert.equal(policy.isSignedContextEnvironment({
    ...env, OPSC_REQUIRE_SIGNED_TENANT_CONTEXT: 'false'
  }, readiness), false);
  assert.equal(policy.isSignedContextEnvironment({
    ...env, OPSC_SIGNED_TENANT_CONTEXT_SESSION_AUTOBIND_ENABLED: 'true'
  }, readiness), false);
  assert.equal(policy.isSelfHosted({ OPSC_RELEASE_PROOF_MODE: 'vercel' }), false);
});


test('operational-code GET is a real signed read; similar paths and unsafe methods are not admitted',()=>{
 assert.equal(policy.isSignedTenantContextRouteDefinition('GET','/api/v1/operational-codes','read'),true);
 assert.equal(policy.isSignedTenantContextRouteDefinition('POST','/api/v1/operational-codes','write'),false);
 assert.equal(policy.isSignedTenantContextRouteDefinition('GET','/api/v1/operational-codes-extra','read'),false);
 assert.ok(signedTenantRouteManifest.routes.some(r=>r.method==='GET'&&r.path==='/api/v1/operational-codes'&&r.operation==='read'));
});

test('sector authorization admin routes require an explicit Preview-only signed-context flag', () => {
  const request={method:'POST',url:'/api/v1/admin/sectors/warehouses/warehouse-1/map'};
  assert.equal(policy.signedSectorAuthorizationPreviewEnabled(request,{
    VERCEL_ENV:'preview',
    OPSC_SIGNED_TENANT_CONTEXT_SECTOR_AUTHZ_PREVIEW_ENABLED:'true'
  }),true);
  assert.equal(policy.signedContextRequested(request,{
    VERCEL_ENV:'preview',
    OPSC_SIGNED_TENANT_CONTEXT_SECTOR_AUTHZ_PREVIEW_ENABLED:'true'
  }),true);
  assert.equal(policy.signedSectorAuthorizationPreviewEnabled(request,{
    VERCEL_ENV:'preview'
  }),false);
  assert.equal(policy.signedSectorAuthorizationPreviewEnabled(request,{
    VERCEL_ENV:'production',
    OPSC_SIGNED_TENANT_CONTEXT_SECTOR_AUTHZ_PREVIEW_ENABLED:'true'
  }),false);
  assert.equal(policy.signedTenantContextRouteError(request,{
    VERCEL_ENV:'production',
    OPSC_REQUIRE_SIGNED_TENANT_CONTEXT:'true',
    OPSC_SIGNED_TENANT_CONTEXT_SECTOR_AUTHZ_PREVIEW_ENABLED:'true'
  }), 'SIGNED_TENANT_CONTEXT_ROUTE_NOT_ENABLED');
});
