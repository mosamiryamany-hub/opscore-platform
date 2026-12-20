'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const worker = fs.readFileSync(path.join(root, 'scripts/privacy-retention-worker.js'), 'utf8');
const packageJson = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const { isPostgresConfig } = require('../scripts/privacy-retention-worker');
test('privacy retention worker requires an explicit tenant and pins PostgreSQL system context', () => {
  assert.match(worker, /OPSC_PRIVACY_RETENTION_ORGANIZATION_REQUIRED/);
  assert.equal(isPostgresConfig({ databaseEngine: 'sqlite', databaseUrl: 'postgres://db.example/opscore' }), false);
  assert.equal(isPostgresConfig({ databaseEngine: 'postgres', databaseUrl: null }), true);
  assert.equal(isPostgresConfig({ databaseEngine: 'sqlite', databaseUrl: null }), false);
  assert.match(worker, /PRIVACY_RETENTION_TENANT_PIN_REQUIRED/);
  assert.match(worker, /db\.setSession\(\{ tenantId: id, accessMode: 'system' \}\)/);
  assert.match(worker, /runWithRequest\(execute\)/);
  assert.match(worker, /purgeExpiredForTenant\(db, id/);
  assert.match(worker, /openDatabase\(config\)/);
  assert.match(worker, /sessionRetentionOnly:\s*true/);
  assert.match(worker, /locationRetentionDays:/);
  assert.match(worker, /trackingSessionRetentionDays:/);
  assert.match(worker, /fleetTelemetryRetentionDays:/);
  assert.doesNotMatch(worker, /SELECT\s+id\s+FROM\s+organizations/i);
});
test('privacy retention worker is exposed as an explicit operator-invoked command', () => {
  assert.equal(packageJson.scripts['privacy:retention:run'], 'node scripts/privacy-retention-worker.js');
});
