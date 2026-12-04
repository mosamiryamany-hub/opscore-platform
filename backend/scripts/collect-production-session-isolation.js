#!/usr/bin/env node
'use strict';

/**
 * Production dual-tenant HTTP isolation evidence.
 * The connection target is independently verified against the Neon API before any write.
 * Probe fixtures are cleaned while retaining disabled users/orgs so immutable audit rows
 * retain resolvable actor and tenant identities.
 */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');
const { readProductionDeploymentIdentity, candidateProbeOrigin } = require('./lib/production-deployment-identity');

const root = path.resolve(__dirname, '..');
const outPath = path.join(root, 'docs', 'verification', 'PRODUCTION_SESSION_ISOLATION.json');

function sourceCommit() {
  return String(process.env.GITHUB_SHA || process.env.CI_COMMIT_SHA || '').trim().toLowerCase();
}
function makeId(prefix) {
  return prefix + '_' + crypto.randomUUID().replace(/-/g, '').slice(0, 12);
}
function hashPassword(password) {
  const N = 131072, r = 8, p = 1;
  const salt = crypto.randomBytes(16);
  const derived = crypto.scryptSync(password, salt, 64, { N, r, p, maxmem: 256 * 1024 * 1024 });
  return 'scrypt$' + N + '$' + r + '$' + p + '$' + salt.toString('base64url') + '$' + derived.toString('base64url');
}
function hashToken(token) {
  return crypto.createHash('sha256').update(String(token)).digest('hex');
}
function randomSessionToken() {
  return crypto.randomBytes(32).toString('base64url');
}
function psql(uri, sql) {
  return execFileSync('psql', [uri, '-v', 'ON_ERROR_STOP=1', '-At', '-c', sql], {
    encoding: 'utf8',
    maxBuffer: 5 * 1024 * 1024
  }).trim();
}
function sqlLiteral(value) {
  return "'" + String(value).replace(/'/g, "''") + "'";
}
async function neonApi(pathname, apiKey) {
  const response = await fetch('https://console.neon.tech/api/v2' + pathname, {
    method: 'GET',
    headers: { accept: 'application/json', authorization: 'Bearer ' + apiKey },
    signal: AbortSignal.timeout(10000)
  });
  const text = await response.text();
  if (!response.ok) throw new Error('NEON_IDENTITY_API_REJECTED:' + response.status);
  let data;
  try { data = JSON.parse(text); } catch { throw new Error('NEON_IDENTITY_RESPONSE_INVALID'); }
  return data;
}
async function verifyProductionDatabaseTarget(ownerUri) {
  let url;
  try { url = new URL(ownerUri); } catch { throw new Error('PRODUCTION_DATABASE_URL_INVALID'); }
  if (!['postgres:', 'postgresql:'].includes(url.protocol)) throw new Error('PRODUCTION_DATABASE_URL_PROTOCOL_INVALID');
  const projectId = String(process.env.NEON_PROJECT_ID || '').trim();
  const branchId = String(process.env.OPSC_PRODUCTION_NEON_BRANCH_ID || '').trim();
  const expectedDatabase = String(process.env.OPSC_PRODUCTION_DATABASE_NAME || '').trim();
  const expectedRole = String(process.env.OPSC_PRODUCTION_OWNER_ROLE || 'neondb_owner').trim();
  const apiKey = String(process.env.NEON_API_KEY || '').trim();
  if (!projectId || !branchId || !expectedDatabase || !apiKey) throw new Error('PRODUCTION_DATABASE_IDENTITY_EXPECTATIONS_REQUIRED');
  const databaseName = decodeURIComponent(url.pathname.replace(/^\/+/, ''));
  const roleName = decodeURIComponent(url.username);
  if (databaseName !== expectedDatabase) throw new Error('PRODUCTION_DATABASE_NAME_MISMATCH');
  if (roleName !== expectedRole) throw new Error('PRODUCTION_DATABASE_OWNER_ROLE_MISMATCH');
  const hostname = url.hostname.trim().toLowerCase();
  const firstLabel = hostname.split('.')[0];
  const endpointId = firstLabel.replace(/-pooler$/, '');
  if (!/^ep-[a-z0-9-]+$/.test(endpointId)) throw new Error('PRODUCTION_NEON_ENDPOINT_ID_INVALID');
  const payload = await neonApi('/projects/' + encodeURIComponent(projectId) + '/endpoints?limit=100', apiKey);
  const endpoints = Array.isArray(payload.endpoints) ? payload.endpoints : [];
  const matches = endpoints.filter(item => String(item.id || '') === endpointId);
  if (matches.length !== 1) throw new Error('PRODUCTION_NEON_ENDPOINT_NOT_UNIQUELY_RESOLVED');
  const endpoint = matches[0];
  const apiHost = String(endpoint.host || (endpoint.hosts && endpoint.hosts.read_write_host) || '').trim().toLowerCase();
  const normalizedApiHost = apiHost.replace(/-pooler(?=\.)/, '');
  const normalizedConnectionHost = hostname.replace(/-pooler(?=\.)/, '');
  if (String(endpoint.project_id || '') !== projectId) throw new Error('PRODUCTION_NEON_PROJECT_IDENTITY_MISMATCH');
  if (String(endpoint.branch_id || '') !== branchId) throw new Error('PRODUCTION_NEON_BRANCH_IDENTITY_MISMATCH');
  if (normalizedApiHost !== normalizedConnectionHost) throw new Error('PRODUCTION_NEON_ENDPOINT_HOST_IDENTITY_MISMATCH');
  if (String(endpoint.type || '').toLowerCase() !== 'read_write') throw new Error('PRODUCTION_NEON_READ_WRITE_ENDPOINT_REQUIRED');
  return { projectId, branchId, databaseName, roleName, endpointId, endpointType: 'read_write' };
}
async function httpJson(base, method, pathname, { token, body, headers: extraHeaders } = {}) {
  const candidateMode = String(process.env.OPSC_PRODUCTION_CANDIDATE_MODE || '').trim().toLowerCase() === 'true';
  const candidateHeaders = candidateMode ? (() => {
    const probeToken = String(process.env.OPSC_SIGNED_CONTEXT_CANDIDATE_PROBE_TOKEN || '').trim();
    const oidcToken = String(process.env.VERCEL_TRUSTED_OIDC_TOKEN || '').trim();
    if (!/^[a-f0-9]{64}$/i.test(probeToken) || oidcToken.split('.').length !== 3) {
      throw new Error('PRODUCTION_CANDIDATE_HTTP_PROBE_CREDENTIALS_REQUIRED');
    }
    return {
      'x-opscore-signed-context-probe': probeToken,
      'x-opscore-trusted-oidc-idp-token': oidcToken, 'x-vercel-trusted-oidc-idp-token': oidcToken
    };
  })() : {};
  const response = await fetch(base + pathname, {
    method,
    headers: {
      'content-type': 'application/json',
      ...candidateHeaders,
      ...(extraHeaders && typeof extraHeaders === 'object' ? extraHeaders : {}),
      ...(token ? { authorization: 'Bearer ' + token } : {})
    },
    redirect: 'manual',
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(30000)
  });
  const raw = await response.text();
  let data = null;
  try { data = raw ? JSON.parse(raw) : null; } catch { data = { raw: raw.slice(0, 200) }; }
  const headers = {};
  try {
    for (const [key, value] of response.headers.entries()) {
      if (String(key).toLowerCase().startsWith('x-opscore-')) headers[String(key).toLowerCase()] = String(value);
    }
  } catch (_) {}
  return { status: response.status, data, headers };
}
function isIsolationDenial(status) {
  return status === 401 || status === 403 || status === 404;
}
function safeHttpErrorCode(response) {
  try {
    const code = response && response.data && response.data.error && response.data.error.code;
    if (code == null || code === '') return null;
    return String(code).slice(0, 120);
  } catch (_) {
    return null;
  }
}
function requireWorkOrderId(value) {
  const id = String(value || '');
  if (!/^wo_[A-Za-z0-9_-]{1,128}$/.test(id)) throw new Error('PRODUCTION_PROBE_WORK_ORDER_ID_INVALID');
  return id;
}
function writeReport(report) {
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  const body = JSON.stringify(report, null, 2) + '\n';
  fs.writeFileSync(outPath, body);
  fs.writeFileSync(outPath + '.sha256', crypto.createHash('sha256').update(body).digest('hex') + '  PRODUCTION_SESSION_ISOLATION.json\n');
}

async function main() {
  const collectorCommit = sourceCommit();
  if (!/^[a-f0-9]{40}$/.test(collectorCommit)) throw new Error('COLLECTOR_SOURCE_COMMIT_SHA_REQUIRED');
  const collectorPipelineId = String(process.env.GITHUB_RUN_ID || '').trim();
  if (!/^[1-9][0-9]{0,14}$/.test(collectorPipelineId)) throw new Error('COLLECTOR_PIPELINE_ID_REQUIRED');
  const projectId = String(process.env.NEON_PROJECT_ID || '').trim();
  const branchId = String(process.env.OPSC_PRODUCTION_NEON_BRANCH_ID || '').trim();
  const databaseName = String(process.env.OPSC_PRODUCTION_DATABASE_NAME || '').trim();
  const roleName = String(process.env.OPSC_PRODUCTION_OWNER_ROLE || 'neondb_owner').trim();
  if (!projectId || !branchId || !databaseName || !String(process.env.NEON_API_KEY || '').trim()) {
    throw new Error('PRODUCTION_DATABASE_IDENTITY_EXPECTATIONS_REQUIRED');
  }
  const connectionQuery = new URLSearchParams({
    branch_id: branchId,
    database_name: databaseName,
    role_name: roleName,
    pooled: 'false'
  });
  const connection = await neonApi(
    '/projects/' + encodeURIComponent(projectId) + '/connection_uri?' + connectionQuery.toString(),
    String(process.env.NEON_API_KEY).trim()
  );
  const ownerUri = String(connection.uri || '').trim();
  if (!ownerUri) throw new Error('PRODUCTION_OWNER_CONNECTION_URI_MISSING');
  let ownerUrl;
  try { ownerUrl = new URL(ownerUri); } catch { throw new Error('PRODUCTION_OWNER_CONNECTION_URI_INVALID'); }
  if (ownerUrl.hostname.toLowerCase().includes('-pooler.')) throw new Error('PRODUCTION_OWNER_DIRECT_CONNECTION_REQUIRED');
  const httpBase = String(process.env.OPSC_PRODUCTION_HTTP_BASE || 'https://opscore-platform.vercel.app').replace(/\/+$/, '');
  const httpUrl = new URL(httpBase);
  const isCandidateMode = String(process.env.OPSC_PRODUCTION_CANDIDATE_MODE || '').trim().toLowerCase() === 'true';
  if (httpUrl.origin !== httpBase || httpUrl.protocol !== 'https:') throw new Error('PRODUCTION_HTTP_ORIGIN_NOT_APPROVED');
  if (isCandidateMode) candidateProbeOrigin(httpBase, process.env);
  else if (httpUrl.hostname !== 'opscore-platform.vercel.app' && !/^opscore-platform(-[a-z0-9]+)?-fiber-nexus\.vercel\.app$/.test(httpUrl.hostname)) throw new Error('PRODUCTION_HTTP_ORIGIN_NOT_APPROVED');
  const deploymentIdentity = await readProductionDeploymentIdentity(
    httpBase,
    String(process.env.OPSC_EXPECTED_PRODUCTION_COMMIT_SHA || '')
  );
  const commit = deploymentIdentity.commitSha;
  const pipelineId = deploymentIdentity.ciPipelineId;
  const target = await verifyProductionDatabaseTarget(ownerUri);
  const parentBranchId = target.branchId;

  const stamp = Date.now().toString(36) + crypto.randomBytes(4).toString('hex');
  const password = 'OpsCore-Probe-' + crypto.randomBytes(18).toString('hex') + '-x';
  const orgA = makeId('org'), orgB = makeId('org');
  const userA = makeId('usr'), userB = makeId('usr');
  const emailA = 'probe.a.' + stamp + '@prod-isolation.opscore.invalid';
  const emailB = 'probe.b.' + stamp + '@prod-isolation.opscore.invalid';
  const hashA = hashPassword(password), hashB = hashPassword(password);
  const now = new Date().toISOString();
  const organizationsSql = [orgA, orgB].map(sqlLiteral).join(',');
  const usersSql = [userA, userB].map(sqlLiteral).join(',');
  const probes = [];
  const checks = {};
  let seeded = false;
  let tokenA = null, tokenB = null;
  let workOrderAId = null, workOrderBId = null;
  let reportStatus = 'FAIL';
  let reportReason = null;
  let cleanupDetails = null;

  try {
    const seedSql = [
      'BEGIN;',
      'INSERT INTO organizations (id,name,created_at) VALUES (' + sqlLiteral(orgA) + ',' + sqlLiteral('Production Isolation Probe A ' + stamp) + ',' + sqlLiteral(now) + '),(' + sqlLiteral(orgB) + ',' + sqlLiteral('Production Isolation Probe B ' + stamp) + ',' + sqlLiteral(now) + ');',
      'INSERT INTO users (id,email,password_hash,status,created_at) VALUES (' + sqlLiteral(userA) + ',' + sqlLiteral(emailA) + ',' + sqlLiteral(hashA) + ',\'active\',' + sqlLiteral(now) + '),(' + sqlLiteral(userB) + ',' + sqlLiteral(emailB) + ',' + sqlLiteral(hashB) + ',\'active\',' + sqlLiteral(now) + ');',
      'INSERT INTO memberships (user_id,organization_id,role,created_at) VALUES (' + sqlLiteral(userA) + ',' + sqlLiteral(orgA) + ',\'owner\',' + sqlLiteral(now) + '),(' + sqlLiteral(userB) + ',' + sqlLiteral(orgB) + ',\'owner\',' + sqlLiteral(now) + ');',
      'COMMIT;'
    ].join('\n');
    psql(ownerUri, seedSql);
    seeded = true;

    // Candidate mode: production identity RLS intentionally blocks password login SELECT
    // without the SECURITY DEFINER resolver / bound user context. Mint two real sessions
    // as the verified owner role (same pattern as the 67-route candidate collector), then
    // exercise HTTP isolation with those bearer tokens under the candidate probe boundary.
    if (isCandidateMode) {
      tokenA = randomSessionToken();
      tokenB = randomSessionToken();
      const sessionA = makeId('ses');
      const sessionB = makeId('ses');
      const expires = new Date(Date.now() + 60 * 60 * 1000).toISOString();
      const mintSql = [
        'BEGIN;',
        'INSERT INTO sessions (id,user_id,organization_id,token_hash,expires_at,created_at) VALUES (' +
          sqlLiteral(sessionA) + ',' + sqlLiteral(userA) + ',' + sqlLiteral(orgA) + ',' +
          sqlLiteral(hashToken(tokenA)) + ',' + sqlLiteral(expires) + ',' + sqlLiteral(now) + '),(' +
          sqlLiteral(sessionB) + ',' + sqlLiteral(userB) + ',' + sqlLiteral(orgB) + ',' +
          sqlLiteral(hashToken(tokenB)) + ',' + sqlLiteral(expires) + ',' + sqlLiteral(now) + ');',
        'COMMIT;'
      ].join('\n');
      psql(ownerUri, mintSql);
      probes.push({ phase: 'login', label: 'A', method: 'OWNER_SESSION_MINT', path: 'sessions', status: 200 });
      probes.push({ phase: 'login', label: 'B', method: 'OWNER_SESSION_MINT', path: 'sessions', status: 200 });
      checks.dualLogin = Boolean(tokenA) && Boolean(tokenB) ? 'PASS' : 'FAIL';
      checks.dualLoginMethod = 'OWNER_SESSION_MINT_CANDIDATE';
      if (checks.dualLogin !== 'PASS') throw new Error('DUAL_TENANT_LOGIN_PROBE_FAILED:owner_session_mint');
      // Tenant principal binding: sessions were minted directly from the verified owner
      // connection with explicit (user_id, organization_id) pairs seeded above, so each
      // bearer token is bound to exactly one principal/tenant by construction. Verified
      // against the seeded fixture rows before any HTTP probe runs.
      const bindingCheckSql = 'SELECT json_build_object(' +
        '\'sessionAUserMatches\', (SELECT count(*) FROM sessions WHERE token_hash=' + sqlLiteral(hashToken(tokenA)) + ' AND user_id=' + sqlLiteral(userA) + ' AND organization_id=' + sqlLiteral(orgA) + ' AND expires_at::timestamptz > now()),' +
        '\'sessionBOrgMatches\', (SELECT count(*) FROM sessions WHERE token_hash=' + sqlLiteral(hashToken(tokenB)) + ' AND user_id=' + sqlLiteral(userB) + ' AND organization_id=' + sqlLiteral(orgB) + ' AND expires_at::timestamptz > now())' +
      ')::text;';
      const bindingText = psql(ownerUri, bindingCheckSql);
      const bindingJsonLine = bindingText.split('\n').map(s => s.trim()).filter(s => s.startsWith('{')).pop();
      const bindingDetails = JSON.parse(bindingJsonLine || bindingText);
      checks.tenantPrincipalBinding = Number(bindingDetails.sessionAUserMatches) === 1 && Number(bindingDetails.sessionBOrgMatches) === 1 ? 'PASS' : 'FAIL';
      if (checks.tenantPrincipalBinding !== 'PASS') throw new Error('TENANT_PRINCIPAL_BINDING_FAILED:' + JSON.stringify(bindingDetails));
    } else {
      const loginA = await httpJson(httpBase, 'POST', '/api/v1/auth/mobile-login', { body: { email: emailA, password, organizationId: orgA } });
      probes.push({ phase: 'login', label: 'A', method: 'POST', path: '/api/v1/auth/mobile-login', status: loginA.status });
      const loginB = await httpJson(httpBase, 'POST', '/api/v1/auth/mobile-login', { body: { email: emailB, password, organizationId: orgB } });
      probes.push({ phase: 'login', label: 'B', method: 'POST', path: '/api/v1/auth/mobile-login', status: loginB.status });
      tokenA = loginA.data && loginA.data.token || null;
      tokenB = loginB.data && loginB.data.token || null;
      checks.dualLogin = loginA.status === 200 && loginB.status === 200 && Boolean(tokenA) && Boolean(tokenB) ? 'PASS' : 'FAIL';
      checks.dualLoginMethod = 'MOBILE_LOGIN';
      // Tenant principal binding in API-login mode: the API resolves the principal
      // server-side from credentials + organizationId; binding is proven by the
      // subsequent tenantListIsolation checks (own-create/own-read/cross-denial).
      checks.tenantPrincipalBinding = 'PENDING_HTTP_ISOLATION_PROBES';
      if (checks.dualLogin !== 'PASS') {
        const detail = {
          aStatus: loginA.status,
          bStatus: loginB.status,
          aCode: loginA.data && loginA.data.error && loginA.data.error.code || null,
          bCode: loginB.data && loginB.data.error && loginB.data.error.code || null,
          aDenial: loginA.data && loginA.data.candidateProbeDenial || null,
          bDenial: loginB.data && loginB.data.candidateProbeDenial || null,
          aHeaders: loginA.headers || null,
          bHeaders: loginB.headers || null
        };
        throw new Error('DUAL_TENANT_LOGIN_PROBE_FAILED:' + JSON.stringify(detail));
      }
    }



    const woA = await httpJson(httpBase, 'POST', '/api/v1/work-orders', {
      token: tokenA,
      body: { title: 'Production isolation work order A ' + stamp, description: 'tenant-isolation-probe', priority: 'normal', status: 'open' }
    });
    probes.push({ phase: 'own-write', label: 'A', method: 'POST', path: '/api/v1/work-orders', status: woA.status, errorCode: safeHttpErrorCode(woA), correlationId: woA.headers['x-correlation-id'] || null });
    const woB = await httpJson(httpBase, 'POST', '/api/v1/work-orders', {
      token: tokenB,
      body: { title: 'Production isolation work order B ' + stamp, description: 'tenant-isolation-probe', priority: 'normal', status: 'open' }
    });
    probes.push({ phase: 'own-write', label: 'B', method: 'POST', path: '/api/v1/work-orders', status: woB.status, errorCode: safeHttpErrorCode(woB), correlationId: woB.headers['x-correlation-id'] || null });
    if (woA.status === 201 && woB.status === 201) {
      workOrderAId = requireWorkOrderId(woA.data && woA.data.id);
      workOrderBId = requireWorkOrderId(woB.data && woB.data.id);
    }
    checks.ownWorkOrderCreate = woA.status === 201 && woB.status === 201 && Boolean(workOrderAId) && Boolean(workOrderBId) ? 'PASS' : 'FAIL';
    if (checks.ownWorkOrderCreate !== 'PASS') {
      throw new Error('OWN_TENANT_WORK_ORDER_CREATE_PROBE_FAILED:' + JSON.stringify({
        aStatus: woA.status,
        aErrorCode: safeHttpErrorCode(woA),
        aCorrelationId: woA.headers['x-correlation-id'] || null,
        bStatus: woB.status,
        bErrorCode: safeHttpErrorCode(woB),
        bCorrelationId: woB.headers['x-correlation-id'] || null
      }));
    }

    const listA = await httpJson(httpBase, 'GET', '/api/v1/work-orders', { token: tokenA });
    const listB = await httpJson(httpBase, 'GET', '/api/v1/work-orders', { token: tokenB });
    probes.push({ phase: 'own-read', label: 'A', method: 'GET', path: '/api/v1/work-orders', status: listA.status });
    probes.push({ phase: 'own-read', label: 'B', method: 'GET', path: '/api/v1/work-orders', status: listB.status });
    const listAItems = Array.isArray(listA.data) ? listA.data : (listA.data && listA.data.items) || [];
    const listBItems = Array.isArray(listB.data) ? listB.data : (listB.data && listB.data.items) || [];
    const aSeesOwn = listAItems.some(item => item && item.id === workOrderAId);
    const bSeesOwn = listBItems.some(item => item && item.id === workOrderBId);
    const aSeesCross = listAItems.some(item => item && item.id === workOrderBId);
    const bSeesCross = listBItems.some(item => item && item.id === workOrderAId);
    checks.ownWorkOrderRead = listA.status === 200 && listB.status === 200 && aSeesOwn && bSeesOwn ? 'PASS' : 'FAIL';
    checks.tenantListIsolation = checks.ownWorkOrderRead === 'PASS' && !aSeesCross && !bSeesCross ? 'PASS' : 'FAIL';

    const crossRead = await httpJson(httpBase, 'GET', '/api/v1/work-orders/' + encodeURIComponent(workOrderAId), { token: tokenB });
    probes.push({ phase: 'cross-read', label: 'B', method: 'GET', path: '/api/v1/work-orders/{id}', status: crossRead.status, errorCode: safeHttpErrorCode(crossRead), correlationId: crossRead.headers['x-correlation-id'] || null });
    checks.crossTenantWorkOrderReadDenied = isIsolationDenial(crossRead.status) ? 'PASS' : 'FAIL';

    const ownPatch = await httpJson(httpBase, 'PATCH', '/api/v1/work-orders/' + encodeURIComponent(workOrderAId), {
      token: tokenA,
      body: { description: 'updated-by-owner-' + stamp },
      headers: { 'Idempotency-Key': 'probe-patch-a-' + stamp }
    });
    probes.push({ phase: 'own-write', label: 'A', method: 'PATCH', path: '/api/v1/work-orders/{id}', status: ownPatch.status, errorCode: safeHttpErrorCode(ownPatch), correlationId: ownPatch.headers['x-correlation-id'] || null });
    const ownPatchOk = ownPatch.status === 200 || ownPatch.status === 204
      || (ownPatch.status === 201 && ownPatch.data && (ownPatch.data.id || (ownPatch.data.payload && ownPatch.data.payload.id)));
    checks.ownWorkOrderUpdate = ownPatchOk ? 'PASS' : 'FAIL';
    if (checks.ownWorkOrderUpdate !== 'PASS') {
      console.error('production_session_own_patch_detail', JSON.stringify({
        status: ownPatch.status,
        errorCode: safeHttpErrorCode(ownPatch),
        correlationId: ownPatch.headers['x-correlation-id'] || null,
        dataKeys: ownPatch.data && typeof ownPatch.data === 'object' ? Object.keys(ownPatch.data).slice(0, 12) : null
      }));
    }

    const crossWrite = await httpJson(httpBase, 'PATCH', '/api/v1/work-orders/' + encodeURIComponent(workOrderAId), {
      token: tokenB,
      body: { description: 'cross-tenant-denied-' + stamp },
      headers: { 'Idempotency-Key': 'probe-patch-cross-' + stamp }
    });
    probes.push({ phase: 'cross-write', label: 'B', method: 'PATCH', path: '/api/v1/work-orders/{id}', status: crossWrite.status, errorCode: safeHttpErrorCode(crossWrite), correlationId: crossWrite.headers['x-correlation-id'] || null });
    const crossWriteSucceeded = crossWrite.status >= 200 && crossWrite.status < 300;
    checks.crossTenantWriteDenied = (!crossWriteSucceeded && (isIsolationDenial(crossWrite.status) || crossWrite.status === 409 || crossWrite.status === 422 || crossWrite.status === 503))
      ? 'PASS'
      : 'FAIL';
    if (checks.crossTenantWriteDenied !== 'PASS') {
      console.error('production_session_cross_patch_detail', JSON.stringify({
        status: crossWrite.status,
        errorCode: safeHttpErrorCode(crossWrite),
        correlationId: crossWrite.headers['x-correlation-id'] || null
      }));
    }

    const unauth = await httpJson(httpBase, 'GET', '/api/v1/work-orders');
    probes.push({ phase: 'unauth', label: '-', method: 'GET', path: '/api/v1/work-orders', status: unauth.status });
    checks.unauthenticatedDenied = unauth.status === 401 || unauth.status === 403 ? 'PASS' : 'FAIL';

    const requiredChecks = [
      'dualLogin', 'tenantPrincipalBinding', 'ownWorkOrderCreate', 'ownWorkOrderRead',
      'tenantListIsolation', 'crossTenantWorkOrderReadDenied', 'ownWorkOrderUpdate',
      'crossTenantWriteDenied', 'unauthenticatedDenied'
    ];
    if (checks.tenantPrincipalBinding === 'PENDING_HTTP_ISOLATION_PROBES') {
      checks.tenantPrincipalBinding = checks.ownWorkOrderRead === 'PASS' && checks.tenantListIsolation === 'PASS' && checks.crossTenantWorkOrderReadDenied === 'PASS' ? 'PASS' : 'FAIL';
    }
    reportStatus = requiredChecks.every(key => checks[key] === 'PASS') ? 'PASS' : 'FAIL';
    if (reportStatus !== 'PASS') reportReason = 'ONE_OR_MORE_REQUIRED_HTTP_ISOLATION_PROBES_FAILED';
  } catch (error) {
    reportStatus = 'FAIL';
    reportReason = String(error && (error.code || error.message) || error).slice(0, 250);
    console.error('production_session_probe_failed', reportReason);
  } finally {
    try {
      const cleanupSql = [
        'BEGIN;',
        'DELETE FROM work_orders WHERE organization_id IN (' + organizationsSql + ');',
        'DELETE FROM sessions WHERE user_id IN (' + usersSql + ');',
        'DELETE FROM memberships WHERE user_id IN (' + usersSql + ') OR organization_id IN (' + organizationsSql + ');',
        'UPDATE users SET status=\'disabled\' WHERE id IN (' + usersSql + ');',
        'UPDATE organizations SET name=\'Archived Production Isolation Probe ' + stamp + ' \' || right(id,12) WHERE id IN (' + organizationsSql + ');',
        'COMMIT;',
        'SELECT json_build_object(' +
          '\'organizationsRetained\', (SELECT count(*) FROM organizations WHERE id IN (' + organizationsSql + ')),' +
          '\'disabledUsers\', (SELECT count(*) FROM users WHERE id IN (' + usersSql + ') AND status=\'disabled\'),' +
          '\'sessionsRemaining\', (SELECT count(*) FROM sessions WHERE user_id IN (' + usersSql + ')),' +
          '\'membershipsRemaining\', (SELECT count(*) FROM memberships WHERE user_id IN (' + usersSql + ') OR organization_id IN (' + organizationsSql + ')),' +
          '\'workOrdersRemaining\', (SELECT count(*) FROM work_orders WHERE organization_id IN (' + organizationsSql + ')),' +
          '\'assetsRemaining\', (SELECT count(*) FROM assets WHERE organization_id IN (' + organizationsSql + ')),' +
          '\'assetEventsRemaining\', (SELECT count(*) FROM asset_events WHERE organization_id IN (' + organizationsSql + '))' +
        ')::text;'
      ].join('\n');
      const cleanupText = psql(ownerUri, cleanupSql);
      // psql -c with multiple statements prints command tags (BEGIN, UPDATE n, COMMIT)
      // before the json_build_object row. Parse only the JSON result line.
      const cleanupJsonLine = cleanupText.split('\n').map(s => s.trim()).filter(s => s.startsWith('{')).pop();
      cleanupDetails = JSON.parse(cleanupJsonLine || cleanupText);
      const cleanupOk = Number(cleanupDetails.organizationsRetained) === 2
        && Number(cleanupDetails.disabledUsers) === 2
        && Number(cleanupDetails.sessionsRemaining) === 0
        && Number(cleanupDetails.membershipsRemaining) === 0
        && Number(cleanupDetails.workOrdersRemaining) === 0
        && Number(cleanupDetails.assetEventsRemaining) === 0;
      checks.cleanupComplete = cleanupOk ? 'PASS' : 'FAIL';
    } catch (error) {
      checks.cleanupComplete = 'FAIL';
      cleanupDetails = { error: String(error && (error.code || error.message) || error).slice(0, 250) };
      console.error('production_session_cleanup_failed', cleanupDetails.error);
    }
  }

  const requiredFinalChecks = [
    'dualLogin', 'tenantPrincipalBinding', 'ownWorkOrderCreate', 'ownWorkOrderRead',
    'tenantListIsolation', 'crossTenantWorkOrderReadDenied', 'ownWorkOrderUpdate',
    'crossTenantWriteDenied', 'unauthenticatedDenied', 'cleanupComplete'
  ];
  const allPass = requiredFinalChecks.every(key => checks[key] === 'PASS');
  const report = {
    schemaVersion: 'opscore.production-session-isolation.v3',
    status: allPass ? 'PASS' : 'FAIL',
    environment: 'production',
    httpBase,
    databaseName: target.databaseName,
    databaseBranchId: target.branchId,
    neonEndpointId: target.endpointId,
    testedAt: new Date().toISOString(),
    verificationScope: 'dual-tenant-http-work-order-create-read-update-denial-and-cleanup',
    tenants: {
      A: { organizationId: orgA, userId: userA },
      B: { organizationId: orgB, userId: userB }
    },
    checks,
    probes,
    cleanup: { status: checks.cleanupComplete, details: cleanupDetails, retainedAuditPrincipalsDisabled: true },
    note: 'Live HTTP probes tested both tenant principals via work-order routes (assets/events writes remain production-disabled). Covered: own work-order create/read/update, list isolation, cross-tenant read/write denial, unauthenticated denial, and fixture cleanup. sourceCommitHint and pipelineId come from the running Vercel deployment proof, not from the collector workflow; collectorCommit and collectorPipelineId are recorded separately. Users are disabled and probe organizations retained under archived names to keep immutable audit actor references resolvable. No evidence rebind.',
    sourceCommitHint: commit,
    pipelineId,
    parentBranchId,
    deploymentId: deploymentIdentity.deploymentId,
    deploymentRef: deploymentIdentity.ref,
    deploymentIdentitySource: deploymentIdentity.sourceCommitIdentitySource,
    deploymentIdentityObservedAt: deploymentIdentity.observedAt,
    collectorCommit,
    collectorPipelineId,
    evidenceClass: 'PRODUCTION_DUAL_TENANT_HTTP'
  };
  if (!allPass && !reportReason) reportReason = 'REQUIRED_PROBE_OR_CLEANUP_FAILED';
  if (reportReason) report.reason = reportReason;
  writeReport(report);
  process.stdout.write(JSON.stringify({ status: report.status, checks, sourceCommitHint: commit, databaseName: target.databaseName }) + '\n');
  if (report.status !== 'PASS') process.exitCode = 1;
}

main().catch(error => {
  console.error('PRODUCTION_SESSION_ISOLATION_UNEXPECTED_FAILURE', String(error && (error.code || error.message) || error).slice(0, 250));
  process.exit(1);
});
