'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { Client } = require('pg');

const DATABASE = 'opscore_acceptance';
const PROJECT_ID = 'sweet-union-58466913';
const PRODUCTION_HOST_MARKER = 'ep-winter-leaf-b4d0bwgk';
const MIGRATION = '074_tenant_scoped_postgis_spatial_features.sql';

function fail(code) {
  const error = new Error(code);
  error.code = code;
  throw error;
}

async function main(env = process.env) {
  const raw = String(env.OPSC_MIGRATION_DATABASE_URL || '').trim();
  const expectedHost = String(env.OPSC_MIGRATION_EXPECTED_HOST || '').trim().toLowerCase();
  const expectedBranch = String(env.OPSC_MIGRATION_EXPECTED_BRANCH_ID || '').trim();
  if (!raw || !expectedHost || !/^br-[a-z0-9-]{8,80}$/.test(expectedBranch)) {
    fail('CI_SPATIAL_SCHEMA_TARGET_IDENTITY_REQUIRED');
  }

  let url;
  try { url = new URL(raw); } catch { fail('CI_SPATIAL_SCHEMA_URL_INVALID'); }
  const host = String(url.hostname || '').toLowerCase();
  const database = decodeURIComponent(url.pathname.replace(/^\/+/, '').split('/')[0] || '');
  const role = decodeURIComponent(url.username || '');
  if (!['postgres:', 'postgresql:'].includes(url.protocol)
      || host !== expectedHost
      || !host
      || host.includes('-pooler')
      || host.includes(PRODUCTION_HOST_MARKER)
      || database !== DATABASE
      || role !== 'neondb_owner') {
    fail('CI_SPATIAL_SCHEMA_TARGET_IDENTITY_MISMATCH');
  }

  const migrationPath = path.join(__dirname, '..', 'sql', 'postgres', MIGRATION);
  const migrationSha = crypto.createHash('sha256').update(fs.readFileSync(migrationPath)).digest('hex');
  const client = new Client({
    connectionString: raw,
    ssl: { rejectUnauthorized: true },
    connectionTimeoutMillis: 20000,
    application_name: 'opscore-ci-spatial-schema-verification'
  });

  try {
    await client.connect();
    const identity = (await client.query(
      'SELECT current_database() AS database,current_user AS role'
    )).rows[0];
    if (!identity || identity.database !== DATABASE || identity.role !== 'neondb_owner') {
      fail('CI_SPATIAL_SCHEMA_CONNECTED_IDENTITY_MISMATCH');
    }

    const catalog = (await client.query(`
      SELECT
        c.relrowsecurity AS rls_enabled,
        c.relforcerowsecurity AS force_rls,
        EXISTS (
          SELECT 1 FROM pg_attribute a
          WHERE a.attrelid=c.oid AND a.attname='geom' AND NOT a.attisdropped
            AND a.atttypid='geometry'::regtype
        ) AS geometry_column,
        EXISTS (
          SELECT 1 FROM pg_indexes
          WHERE schemaname='public' AND tablename='spatial_features'
            AND indexname='idx_spatial_features_geom_gist'
            AND indexdef ILIKE '%USING gist%'
        ) AS gist_index,
        (SELECT count(*) FROM pg_policies
          WHERE schemaname='public' AND tablename='spatial_features'
            AND policyname='opscore_tenant_permissive' AND permissive='PERMISSIVE'
            AND roles @> ARRAY['public']::name[]) AS permissive_tenant_policy,
        (SELECT count(*) FROM pg_policies
          WHERE schemaname='public' AND tablename='spatial_features'
            AND policyname='opscore_tenant_boundary_guard' AND permissive='RESTRICTIVE'
            AND roles @> ARRAY['public']::name[]) AS restrictive_tenant_guard
      FROM pg_class c
      JOIN pg_namespace n ON n.oid=c.relnamespace
      WHERE n.nspname='public' AND c.relname='spatial_features' AND c.relkind='r'
    `)).rows[0];

    if (!catalog) fail('CI_SPATIAL_SCHEMA_TABLE_MISSING');
    if (catalog.rls_enabled !== true || catalog.force_rls !== true) fail('CI_SPATIAL_SCHEMA_RLS_NOT_FORCED');
    if (catalog.geometry_column !== true) fail('CI_SPATIAL_SCHEMA_GEOMETRY_COLUMN_MISSING');
    if (catalog.gist_index !== true) fail('CI_SPATIAL_SCHEMA_GIST_INDEX_MISSING');
    if (Number(catalog.permissive_tenant_policy) !== 1
        || Number(catalog.restrictive_tenant_guard) !== 1) {
      fail('CI_SPATIAL_SCHEMA_TENANT_POLICIES_INVALID');
    }

    const ledger = (await client.query(
      'SELECT sha256 FROM public.schema_migrations WHERE filename=$1',
      [MIGRATION]
    )).rows[0];
    if (!ledger || String(ledger.sha256).toLowerCase() !== migrationSha) {
      fail('CI_SPATIAL_SCHEMA_MIGRATION_LEDGER_MISMATCH');
    }

    process.stdout.write(JSON.stringify({
      status: 'PASS',
      database: DATABASE,
      projectId: PROJECT_ID,
      branchId: expectedBranch,
      migration: MIGRATION,
      migrationSha256: migrationSha,
      table: 'public.spatial_features',
      rlsEnabled: true,
      forceRls: true,
      geometryColumn: true,
      gistIndex: true,
      permissiveTenantPolicy: true,
      restrictiveTenantGuard: true,
      productionDatabaseTouched: false
    }) + '\n');
  } finally {
    await client.end().catch(() => {});
  }
}

if (require.main === module) {
  main().catch(error => {
    process.stderr.write('CI_SPATIAL_SCHEMA_VERIFY=FAIL code='
      + String(error && error.code || 'CI_SPATIAL_SCHEMA_VERIFY_FAILED') + '\n');
    process.exitCode = 1;
  });
}

module.exports = { main };
