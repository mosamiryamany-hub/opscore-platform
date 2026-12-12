const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { spawnSync } = require('node:child_process');

const root = path.join(__dirname, '..');

function load(name) {
  return JSON.parse(fs.readFileSync(path.join(root, name), 'utf8'));
}

test('source-derived API inventory and OpenAPI include all known regex-backed operational routes', () => {
  const inventory = load('docs/API_INVENTORY.json');
  const openapi = load('docs/openapi.json');
  const operations = inventory.routes.map(r => `${r.method} ${r.route}`);
  assert.equal(inventory.routeCount, 367, 'inventory must be regenerated from the current server source');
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
  for (const route of [
    'GET /api/v1/auth/oidc/callback',
    'GET /api/v1/auth/oidc/config',
    'GET /api/v1/auth/oidc/start',
    'POST /api/v1/contact-center/conversations/([A-Za-z0-9_-]+)/customer-link',
    'GET /api/v1/contact-center/conversations/([A-Za-z0-9_-]+)/customer-profile',
    'GET /api/v1/contact-center/handoffs/([A-Za-z0-9_-]+)/reassign',
    'POST /api/v1/contact-center/handoffs/([A-Za-z0-9_-]+)/reassign',
    'POST /api/v1/webhook-deliveries/{id}/replay',
    'GET /api/v1/webhook-deliveries/health'
  ]) {
    assert.ok(operations.includes(route), 'new source route missing from inventory: ' + route);
    const [method, pathName] = route.split(' ');
    assert.ok(openapi.paths[pathName]?.[method.toLowerCase()], 'new source route missing from OpenAPI: ' + route);
  }
  for (const entry of inventory.routes) {
    const operation = openapi.paths[entry.route]?.[entry.method.toLowerCase()];
    assert.ok(operation, 'OpenAPI operation missing for ' + entry.method + ' ' + entry.route);
    if (entry.auth === 'required') {
      assert.deepEqual(operation.security, [{ bearerAuth: [] }],
        'required route must retain bearer security: ' + entry.method + ' ' + entry.route);
    } else {
      assert.equal(operation.security, undefined,
        'public/scoped route must not be incorrectly marked bearer-only: ' + entry.method + ' ' + entry.route);
    }
  }
  const metrics = inventory.routes.find(r => r.method === 'GET' && r.route === '/metrics');
  assert.equal(metrics?.auth, 'required', 'metrics remains protected by its bearer token');
  assert.deepEqual(openapi.paths['/metrics']?.get?.security, [{ bearerAuth: [] }]);
});

test('committed API inventory is byte-for-byte equivalent to the source-derived generator output', () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'opscore-api-inventory-'));
  const generatedPath = path.join(temp, 'API_INVENTORY.json');
  try {
    const result = spawnSync(process.execPath, [
      path.join(root, 'scripts', 'api-inventory.js'),
      '--out',
      generatedPath
    ], { cwd: root, encoding: 'utf8' });
    assert.equal(result.status, 0, String(result.stderr || result.stdout || 'api-inventory generator failed'));
    const generated = JSON.parse(fs.readFileSync(generatedPath, 'utf8'));
    const committed = load('docs/API_INVENTORY.json');
    assert.deepEqual(committed, generated, 'API_INVENTORY.json is stale relative to backend/src/server.js');
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
});
