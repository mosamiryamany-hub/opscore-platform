'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const collector = fs.readFileSync(path.join(root, 'scripts', 'collect-production-session-isolation.js'), 'utf8');
const workflow = fs.readFileSync(path.join(root, '..', '.github', 'workflows', 'vercel-deploy.yml'), 'utf8');
const evidenceWorkflow = fs.readFileSync(path.join(root, '..', '.github', 'workflows', 'collect-production-isolation-evidence.yml'), 'utf8');

test('production session evidence requires independently verified Neon project, branch, database and role identity before writes', () => {
  assert.match(collector, /verifyProductionDatabaseTarget\(ownerUri\)/);
  assert.match(collector, /PRODUCTION_NEON_BRANCH_IDENTITY_MISMATCH/);
  assert.match(collector, /PRODUCTION_DATABASE_NAME_MISMATCH/);
  assert.match(collector, /PRODUCTION_DATABASE_OWNER_ROLE_MISMATCH/);
  assert.match(collector, /endpoint\.type/);
  assert.match(collector, /pooled: 'false'/);
  assert.match(collector, /PRODUCTION_OWNER_DIRECT_CONNECTION_REQUIRED/);
  assert.match(collector, /read_write/);
  assert.match(workflow, /OPSC_PRODUCTION_DATABASE_NAME: opscore_acceptance/);
  assert.match(evidenceWorkflow, /OPSC_PRODUCTION_DATABASE_NAME: \$\{\{ inputs\.production_database_name \}\}/);
  assert.match(evidenceWorkflow, /needs\.recovery-point\.result == 'success'/);
});

test('production session write evidence uses work-order HTTP probes (assets/events remain disabled by policy)', () => {
  assert.ok(collector.includes("'POST', '/api/v1/work-orders'"));
  assert.ok(collector.includes("'PATCH', '/api/v1/work-orders/'"));
  assert.ok(collector.includes("'GET', '/api/v1/work-orders'"));
  assert.match(collector, /crossWrite\.status/);
  assert.match(collector, /checks\.ownWorkOrderCreate = woA\.status === 201 && woB\.status === 201/);
  assert.match(collector, /function requireWorkOrderId\(value\)/);
  assert.match(collector, /\^wo_\[A-Za-z0-9_-\]\{1,128\}\$/);
  assert.match(collector, /PRODUCTION_PROBE_WORK_ORDER_ID_INVALID/);
  assert.match(collector, /workOrdersRemaining.*FROM work_orders WHERE organization_id IN/);
  assert.match(collector, /Number\(cleanupDetails\.workOrdersRemaining\) === 0/);
  assert.match(collector, /ownPatchOk/);
  assert.match(collector, /checks\.ownWorkOrderUpdate/);
  assert.match(collector, /checks\.crossTenantWorkOrderReadDenied = isIsolationDenial\(crossRead\.status\)/);
  assert.match(collector, /checks\.crossTenantWriteDenied/);
  assert.match(collector, /crossWriteSucceeded/);
  assert.match(collector, /verificationScope: 'dual-tenant-http-work-order-create-read-update-denial-and-cleanup'/);
  assert.doesNotMatch(collector, /'POST', '\/api\/v1\/assets'/);
  assert.doesNotMatch(collector, /'POST', '\/api\/v1\/assets\/' \+ encodeURIComponent/);
});

test('production session collector identity is derived from Neon connection_uri with explicit branch and database', () => {
  assert.ok(collector.includes("'/connection_uri?' + connectionQuery.toString()"));
  assert.match(collector, /branch_id: branchId/);
  assert.match(collector, /database_name: databaseName/);
  assert.match(collector, /role_name: roleName/);
  assert.doesNotMatch(collector, /OPSC_OWNER_DATABASE_URL/);
  assert.doesNotMatch(collector, /process\.env\.DATABASE_URL/);
});

test('production session collector parses as a Node.js program', () => {
  const file = path.join(root, 'scripts', 'collect-production-session-isolation.js');
  const result = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8', timeout: 10000 });
  assert.equal(result.status, 0, result.stderr || result.stdout);
});

test('candidate session probes require the exact Production candidate origin, OIDC identity, and signed-context probe token', () => {
  assert.match(collector, /candidateProbeOrigin\(httpBase, process\.env\)/);
  assert.match(collector, /OPSC_PRODUCTION_CANDIDATE_MODE/);
  assert.match(collector, /OPSC_SIGNED_CONTEXT_CANDIDATE_PROBE_TOKEN/);
  assert.match(collector, /VERCEL_TRUSTED_OIDC_TOKEN/);
  assert.match(collector, /x-opscore-signed-context-probe/);
  assert.match(collector, /x-vercel-trusted-oidc-idp-token/);
  assert.match(collector, /redirect:\s*'manual'/);
  assert.match(collector, /readProductionDeploymentIdentity\(/);
});

test('candidate session read and cross-tenant denial use work-order routes under signed context', () => {
  assert.match(collector, /httpJson\(httpBase, 'GET', '\/api\/v1\/work-orders', \{ token: tokenA \}\)/);
  assert.match(collector, /httpJson\(httpBase, 'GET', '\/api\/v1\/work-orders', \{ token: tokenB \}\)/);
  assert.match(collector, /checks\.ownWorkOrderRead = listA\.status === 200 && listB\.status === 200 && aSeesOwn && bSeesOwn/);
  assert.match(collector, /checks\.crossTenantWorkOrderReadDenied = isIsolationDenial\(crossRead\.status\)/);
  assert.doesNotMatch(collector, /\/api\/v1\/assets\/\{id\}\/intelligence/);
});

test('cleanup removes work_orders for probe organizations and verifies zero remaining rows', () => {
  assert.match(collector, /DELETE FROM work_orders WHERE organization_id IN/);
  assert.match(collector, /workOrdersRemaining/);
  assert.match(collector, /Number\(cleanupDetails\.workOrdersRemaining\) === 0/);
});
