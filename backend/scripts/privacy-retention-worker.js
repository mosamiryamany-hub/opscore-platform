#!/usr/bin/env node
'use strict';

const config = require('../src/config');
const { purgeExpiredForTenant } = require('../src/data-purger');
const { runWithRequest } = require('../src/pg-database-sync');

const args = process.argv.slice(2);
const organizationId = String((args.find(arg => arg.startsWith('--organization=')) || '').slice('--organization='.length)).trim();
function isPostgresConfig(value) {
  return String(value?.databaseEngine || '').trim().toLowerCase() === 'postgres' || Boolean(value?.databaseUrl);
}
const isPostgres = isPostgresConfig(config);

function retentionDays(name, fallback) {
  const value = Number(process.env[name] || fallback);
  if (!Number.isInteger(value) || value < 1 || value > 365) throw new Error(name + '_INVALID');
  return value;
}

function runRetentionForTenant(db, tenantId) {
  const id = String(tenantId || '').trim();
  if (!id || id !== organizationId) throw new Error('PRIVACY_RETENTION_TENANT_PIN_REQUIRED');
  const execute = () => {
    if (isPostgres) db.setSession({ tenantId: id, accessMode: 'system' });
    return purgeExpiredForTenant(db, id, {
      locationRetentionDays: retentionDays('OPSC_LOCATION_RETENTION_DAYS', 30),
      trackingSessionRetentionDays: retentionDays('OPSC_TRACKING_SESSION_RETENTION_DAYS', 90),
      fleetTelemetryRetentionDays: retentionDays('OPSC_FLEET_TELEMETRY_RETENTION_DAYS', 30),
      sessionRetentionOnly: true
    });
  };
  return isPostgres ? runWithRequest(execute) : execute();
}

async function main() {
  if (!organizationId) throw new Error('OPSC_PRIVACY_RETENTION_ORGANIZATION_REQUIRED');
  let db;
  try {
    if (isPostgres) {
      const { openDatabase } = require('../src/db-open');
      db = openDatabase(config).db;
    } else {
      const { openDb } = require('../src/db');
      db = openDb(config.sqlitePath);
    }
    const result = runRetentionForTenant(db, organizationId);
    process.stdout.write(JSON.stringify({
      status: 'completed',
      engine: isPostgres ? 'postgres' : 'sqlite',
      organizationId,
      result
    }) + '\n');
  } finally {
    if (db) db.close();
  }
}

if (require.main === module) {
  main().catch(error => {
    process.stderr.write(JSON.stringify({
      status: 'failed',
      code: String(error?.code || error?.message || 'PRIVACY_RETENTION_FAILED')
    }) + '\n');
    process.exitCode = 1;
  });
}

module.exports = { runRetentionForTenant, isPostgresConfig };
