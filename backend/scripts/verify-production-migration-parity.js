'use strict';
// Read-only, checksum-exact measurement of the live production database against
// the repository migration inventory. A filename-only match is never a PASS.
const fs = require('node:fs');
const path = require('node:path');
const { Client } = require('pg');
const { readSourceMigrations, reconcileMigrationLedger } = require('../src/production-migration-parity');
const {
  readProductionMigrationCatalog,
  verifyLegacyMigrationCatalog,
  failedLegacyMigrationCatalogVerification
} = require('../src/production-migration-catalog-verifier');

const migrationsDir = path.join(__dirname, '..', 'sql', 'postgres');

async function main(env = process.env) {
  const connectionString = String(env.OPSC_OWNER_DATABASE_URL || '').trim();
  if (!connectionString) {
    process.stderr.write('MISSING_OWNER_DATABASE_URL\n');
    process.exitCode = 1;
    return null;
  }

  const sourceMigrations = readSourceMigrations(migrationsDir);
  const client = new Client({
    connectionString,
    ssl: { rejectUnauthorized: true },
    connectionTimeoutMillis: 20000
  });
  let connected = false;
  let transactionOpen = false;
  try {
    await client.connect();
    connected = true;
    await client.query('BEGIN READ ONLY');
    transactionOpen = true;

    const identityResult = await client.query(
      'SELECT current_database() AS db, current_user AS role_name, inet_server_addr()::text AS addr, version() AS version'
    );
    const ledgerResult = await client.query(
      'SELECT filename, sha256 FROM public.schema_migrations ORDER BY filename'
    );
    const extensionsResult = await client.query(
      "SELECT extname, extversion FROM pg_extension WHERE extname IN ('postgis','vector','pgcrypto','postgis_raster','pg_trgm') ORDER BY extname"
    );
    const tablesResult = await client.query(
      "SELECT count(*)::int AS n FROM information_schema.tables WHERE table_schema = 'public'"
    );
    const rlsResult = await client.query(
      "SELECT count(*)::int AS n FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public' AND c.relrowsecurity"
    );
    const vectorResult = await client.query(
      "SELECT count(*)::int AS n FROM information_schema.columns WHERE udt_name = 'vector'"
    );
    const digestResult = await client.query(
      "SELECT encode(digest('opscore', 'sha256'), 'hex') AS h"
    );
    const postgisResult = await client.query('SELECT postgis_full_version() AS v');

    const identity = identityResult.rows[0];
    let catalogVerification;
    await client.query('SAVEPOINT migration_catalog_verification');
    try {
      const catalog = await readProductionMigrationCatalog(client);
      catalogVerification = verifyLegacyMigrationCatalog(sourceMigrations, ledgerResult.rows, catalog);
      await client.query('RELEASE SAVEPOINT migration_catalog_verification');
    } catch (catalogError) {
      await client.query('ROLLBACK TO SAVEPOINT migration_catalog_verification');
      await client.query('RELEASE SAVEPOINT migration_catalog_verification');
      catalogVerification = failedLegacyMigrationCatalogVerification(
        String(catalogError && catalogError.code || 'CATALOG_VERIFICATION_QUERY_FAILED')
      );
    }
    const reconciliation = {
      ...reconcileMigrationLedger(
        sourceMigrations,
        ledgerResult.rows,
        catalogVerification.verifiedLegacyMigrations
      ),
      catalogVerification
    };
    const evidence = {
      schemaVersion: 'opscore.production-migration-parity.v2',
      measuredAt: new Date().toISOString(),
      headSha: env.HEAD_SHA || null,
      runId: env.RUN_ID || null,
      target: {
        database: identity.db,
        role: identity.role_name,
        serverAddressPresent: Boolean(identity.addr)
      },
      postgresVersion: identity.version,
      postgisVersion: postgisResult.rows[0].v,
      extensions: extensionsResult.rows,
      ...reconciliation,
      publicTables: tablesResult.rows[0].n,
      tablesWithRowLevelSecurity: rlsResult.rows[0].n,
      pgvectorColumns: vectorResult.rows[0].n,
      pgcryptoDigestProbe: digestResult.rows[0].h,
      verdict: reconciliation.status === 'LEDGER_COMPLETE'
        ? 'PRODUCTION_AT_EXACT_MIGRATION_TIP'
        : 'PRODUCTION_MIGRATION_PARITY_NOT_PROVEN'
    };

    await client.query('ROLLBACK');
    transactionOpen = false;

    const out = path.join(
      __dirname, '..', '..', 'docs', 'baseline', 'closure',
      'PRODUCTION_MIGRATION_PARITY_' + evidence.measuredAt.slice(0, 10) + '.json'
    );
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, JSON.stringify(evidence, null, 2) + '\n');
    process.stdout.write(JSON.stringify(evidence, null, 2) + '\n');

    if (evidence.verdict !== 'PRODUCTION_AT_EXACT_MIGRATION_TIP') {
      process.stderr.write('PARITY_FAILED ' + evidence.verdict + '\n');
      process.exitCode = 1;
    }
    return evidence;
  } catch (error) {
    if (transactionOpen) {
      try { await client.query('ROLLBACK'); } catch { /* preserve original failure */ }
    }
    const reason = String(error && error.code || 'MEASUREMENT_FAILED');
    process.stderr.write('MEASUREMENT_FAILED ' + reason + '\n');
    process.exitCode = 1;
    return null;
  } finally {
    if (connected) {
      try { await client.end(); } catch { /* preserve measurement result */ }
    }
  }
}

if (require.main === module) {
  main();
}

module.exports = { main };
