const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');

function load(name) {
  return JSON.parse(fs.readFileSync(path.join(root, name), 'utf8'));
}

test('source-derived API inventory and OpenAPI include all known regex-backed operational routes', () => {
  const inventory = load('docs/API_INVENTORY.json');
  const openapi = load('docs/openapi.json');
  const operations = inventory.routes.map(r => `${r.method} ${r.route}`);
  assert.ok(inventory.routeCount >= 345);
  for (const route of [
    'GET /api/v1/work-orders/{id}/why-blocked',
    'GET /api/v1/work-orders/{id}/work-pack',
    'GET /api/v1/work-orders/{id}/verified-job-record',
    'GET /api/v1/work-orders/{id}/changelog',
    'POST /api/v1/appointments/{id}/reschedule',
    'GET /api/v1/platform/twin/snapshots',
    'POST /api/v1/platform/twin/snapshots',
    'GET /api/v1/platform/twin/snapshots/{id}/verify'
  ]) {
    assert.ok(operations.includes(route), route);
    const [, pathName] = route.split(' ');
    assert.ok(openapi.paths[pathName], `OpenAPI path missing: ${pathName}`);
    assert.ok(openapi.paths[pathName][route.split(' ')[0].toLowerCase()], `OpenAPI method missing: ${route}`);
  }
  assert.equal(Object.prototype.hasOwnProperty.call(openapi.paths['/api/v1/platform/twin/snapshots/{id}/verify'], 'post'), false, 'verification endpoint is GET-only');
  for (const route of ['/api/verify/database','/api/verify/database-security','/api/verify/deployment']) {
    const entry = inventory.routes.find(r => r.method === 'GET' && r.route === route);
    assert.equal(entry?.auth, 'public', `public verification route classification: ${route}`);
    assert.equal(openapi.paths[route]?.get?.security, undefined, `public verification route must not require bearer auth: ${route}`);
  }
  for (const route of [
    'GET /api/v1/contact-center/crm/customers',
    'GET /api/v1/contact-center/conversations/{id}/customer-profile',
    'POST /api/v1/contact-center/conversations/{id}/customer-link',
    'POST /api/v1/contact-center/handoffs/{id}/reassign',
    'GET /api/v1/contact-center/supervisor/agents',
    'GET /api/v1/contact-center/supervisor/activity'
  ]) {
    const [method, pathName] = route.split(' ');
    assert.ok(openapi.paths[pathName]?.[method.toLowerCase()], 'OpenAPI CRM/supervisor operation: ' + route);
    assert.deepEqual(openapi.paths[pathName][method.toLowerCase()].security, [{ bearerAuth: [] }]);
  }
  const supplyContracts = [
    ['GET','/api/v1/supply/warehouses','required','read'],
    ['POST','/api/v1/supply/stock/transfer','required','write'],
    ['GET','/api/v1/supply/purchase-orders/{id}','required','read'],
    ['POST','/api/v1/marketplace/orders/{id}/transition','required','write'],
    ['GET','/api/v1/marketplace/orders/{id}','required','read'],
    ['POST','/api/v1/portal/access','required','admin'],
    ['GET','/api/v1/portal/catalog','customer-cookie',null],
    ['POST','/api/v1/portal/orders','customer-cookie',null],
    ['GET','/api/v1/portal/orders/{id}','customer-cookie',null]
  ];
  for (const [method,route,auth,scope] of supplyContracts) {
    const entry=inventory.routes.find(r=>r.method===method&&r.route===route);
    assert.ok(entry,'missing supply-chain route '+method+' '+route);
    assert.equal(entry.auth,auth,'auth classification for '+route);
    assert.equal(entry.scope,scope,'scope classification for '+route);
    const operation=openapi.paths[route]?.[method.toLowerCase()];
    assert.ok(operation,'OpenAPI operation missing for '+route);
    if(auth==='required') assert.deepEqual(operation.security,[{bearerAuth:[]}]);
    else if(auth==='customer-cookie') assert.deepEqual(operation.security,[{customerSessionCookie:[]}]);
    else assert.equal(operation.security,undefined,'public/scoped routes do not require an authenticated session');
  }
  const tenantApproval = inventory.routes.find(r => r.method === 'POST' && r.route === '/api/v1/auth/tenant-join-approval');
  assert.equal(tenantApproval?.auth, 'required', 'tenant approval decisions require an authenticated organization admin session');
  assert.deepEqual(openapi.paths['/api/v1/auth/tenant-join-approval']?.post?.security, [{ bearerAuth: [] }]);
  const tenantApprovalPage = inventory.routes.find(r => r.method === 'GET' && r.route === '/api/v1/auth/tenant-join-approval');
  assert.equal(tenantApprovalPage?.auth, 'public/scoped', 'the approval page is a token-less HTML shell; the decision POST stays authenticated');
  assert.ok(openapi.paths['/api/v1/auth/tenant-join-approval']?.get, 'OpenAPI GET operation for the approval page');
  assert.equal(openapi.paths['/api/v1/auth/tenant-join-approval']?.get?.security, undefined, 'the approval page does not require a bearer session');
  const basemap = inventory.routes.find(r => r.method === 'GET' && r.route === '/api/v1/map/basemap-config');
  assert.equal(basemap?.auth, 'public', 'basemap opt-in metadata is a public read');
  assert.equal(openapi.paths['/api/v1/map/basemap-config']?.get?.security, undefined);
  const metrics = inventory.routes.find(r => r.method === 'GET' && r.route === '/metrics');
  assert.equal(metrics?.auth, 'required', 'metrics remains protected by its bearer token');
  assert.deepEqual(openapi.paths['/metrics']?.get?.security, [{ bearerAuth: [] }]);
});
