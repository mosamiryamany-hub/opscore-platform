'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const cp = require('node:child_process');
const { loadBranding, loadTenantBranding } = require('../src/branding-config');
const {
  validateServerBaseUrl,
  parseServerInviteLink,
  toServerInviteLink
} = require('../../mobile/src/server-config');

const root = path.resolve(__dirname, '..', '..');
const backendRoot = path.join(root, 'backend');

function runNode(script, env) {
  return cp.spawnSync(process.execPath, [script], {
    cwd: backendRoot,
    env: { ...process.env, ...env },
    encoding: 'utf8',
    timeout: 10000
  });
}

test('team 3 resolves branding only from the authenticated tenant mapping', () => {
  const config = JSON.parse(fs.readFileSync(path.join(backendRoot, 'branding.config.json'), 'utf8'));
  assert.equal(loadBranding().platformName, config.platformName);
  const env = { OPSC_TENANT_BRANDING_JSON: JSON.stringify({
    org_alpha: { ...config, platformName: 'Alpha Ops' },
    org_beta: { ...config, platformName: 'Beta Ops', primaryColor: '#224466' }
  }) };
  const a = loadTenantBranding('org_alpha', env);
  const b = loadTenantBranding('org_beta', env);
  assert.equal(a.platformName, 'Alpha Ops');
  assert.equal(b.platformName, 'Beta Ops');
  assert.notEqual(a.primaryColor, b.primaryColor);
  assert.equal(loadTenantBranding('org_missing', env), null);
  assert.throws(() => loadTenantBranding('org_alpha', { OPSC_TENANT_BRANDING_JSON: '{bad' }), /BRANDING_TENANT_MAP_INVALID/);
  assert.throws(() => loadTenantBranding('../org_alpha', env), /BRANDING_TENANT_ID_INVALID/);
  const server = fs.readFileSync(path.join(backendRoot, 'src', 'server.js'), 'utf8');
  assert.match(server, /url\\.pathname === '\\/api\\/v1\\/me'/);
  assert.match(server, /loadTenantBranding\\(c\\.organizationId\\)/);
});

test('team 3 proves the client obtains branding from its authenticated tenant profile, not public health', () => {
  const client = fs.readFileSync(path.join(backendRoot, 'web', 'branding.js'), 'utf8');
  assert.match(client, /fetch\\('\/api\/v1\/me'/);
  assert.doesNotMatch(client, /fetch\\('\/api\/health'/);
});

test('team 3 preserves per-customer mobile origin validation and invite roundtrip', () => {
  const origins = ['https://tenant-a.example.com', 'https://tenant-b.example.com'];
  for (const origin of origins) {
    assert.equal(validateServerBaseUrl(origin), origin);
    assert.equal(parseServerInviteLink(toServerInviteLink(origin)), origin);
  }
  assert.throws(() => validateServerBaseUrl('http://tenant-a.example.com'), /SERVER_URL_MUST_USE_HTTPS/);
  assert.throws(() => validateServerBaseUrl('https://tenant-a.example.com/customer-a'), /SERVER_URL_MUST_BE_ORIGIN_ONLY/);
});

test('team 3 proves local Demo seed rejects production and PostgreSQL targets', () => {
  const production = runNode('scripts/seed-demo.js', {
    NODE_ENV: 'production',
    SQLITE_PATH: path.join(backendRoot, 'data', 'team3-must-not-exist.sqlite')
  });
  assert.notEqual(production.status, 0);
  assert.match(`${production.stdout}\n${production.stderr}`, /DEMO_SEED_FORBIDDEN_IN_PRODUCTION/);

  const postgres = runNode('scripts/seed-demo.js', {
    NODE_ENV: 'test',
    DATABASE_ENGINE: 'postgres',
    DATABASE_URL: '',
    OPSC_DATABASE_URL: 'postgresql://demo.invalid/opscore_demo',
    SQLITE_PATH: path.join(backendRoot, 'data', 'team3-postgres-must-not-exist.sqlite'),
    OPSC_DEMO_PASSWORD_ADMIN: '',
    OPSC_DEMO_PASSWORD_DISPATCHER: '',
    OPSC_DEMO_PASSWORD_TECHNICIAN: '',
    OPSC_DEMO_PASSWORD_VIEWER: ''
  });
  assert.notEqual(postgres.status, 0);
  assert.match(`${postgres.stdout}\n${postgres.stderr}`, /DEMO_SEED_REQUIRES_LOCAL_SQLITE_ONLY/);
});

test('team 3 proves Demo cleanup requires confirmation and rejects production', () => {
  const cleanup = path.join(backendRoot, 'scripts', 'clean-demo-data.js');
  const noConfirmation = runNode(cleanup, { NODE_ENV: 'test', OPSC_DEMO_CLEANUP: '' });
  assert.notEqual(noConfirmation.status, 0);
  assert.match(`${noConfirmation.stdout}\n${noConfirmation.stderr}`, /DEMO_DATA_CLEANUP_REQUIRES_CONFIRM/);

  const production = runNode(cleanup, { NODE_ENV: 'production', OPSC_DEMO_CLEANUP: 'CONFIRM' });
  assert.notEqual(production.status, 0);
  assert.match(`${production.stdout}\n${production.stderr}`, /DEMO_DATA_CLEANUP_BLOCKED_IN_PRODUCTION/);
});

test('team 3 keeps tenant isolation evidence marked non-production-certified', () => {
  const matrix = fs.readFileSync(path.join(backendRoot, 'test', 'tenant-isolation-matrix.test.js'), 'utf8');
  assert.match(matrix, /productionCertification: false/);
  assert.match(matrix, /isolationCertification: 'NOT_CERTIFIED'/);
  for (const field of ['organization_id', 'memberships', 'attachments', 'notifications', 'dispatcher-map', 'geofences']) {
    assert.match(matrix + fs.readFileSync(path.join(backendRoot, 'src', 'store.js'), 'utf8'), new RegExp(field.replace(/[.*+?^${}()|[\\]\\]/g, '\\\\$&')));
  }
});
