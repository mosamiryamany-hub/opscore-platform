'use strict';
// Read-only measurement of the live production database against the migration inventory.
const fs = require('node:fs');
const path = require('node:path');
const { Client } = require('pg');

const migrationsDir = path.join(__dirname, '..', 'backend', 'sql', 'postgres');
const files = fs.readdirSync(migrationsDir).filter((f) => f.endsWith('.sql')).sort();

(async () => {
  const connectionString = process.env.OPSC_OWNER_DATABASE_URL;
  if (!connectionString) {
    console.error('MISSING_OWNER_DATABASE_URL');
    process.exit(1);
  }
  const client = new Client({ connectionString, ssl: { rejectUnauthorized: false } });
  await client.connect();
  const rows = async (sql) => (await client.query(sql)).rows;

  const identity = (await rows("select current_database() as db, current_user as role_name, inet_server_addr()::text as addr, version() as version"))[0];
  const ledger = (await rows('select filename from public.schema_migrations order by filename')).map((r) => r.filename);
  const extensions = await rows("select extname, extversion from pg_extension where extname in ('postgis','vector','pgcrypto','postgis_raster','pg_trgm') order by extname");
  const publicTables = (await rows("select count(*)::int as n from information_schema.tables where table_schema = 'public'"))[0].n;
  const rlsTables = (await rows("select count(*)::int as n from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relrowsecurity"))[0].n;
  const vectorColumns = (await rows("select count(*)::int as n from information_schema.columns where udt_name = 'vector'"))[0].n;
  const digest = (await rows("select encode(digest('opscore', 'sha256'), 'hex') as h"))[0].h;
  const postgis = (await rows('select postgis_full_version() as v'))[0].v;

  const applied = new Set(ledger);
  const pending = files.filter((f) => !applied.has(f));
  const extraInLedger = ledger.filter((f) => files.indexOf(f) === -1);

  const evidence = {
    measuredAt: new Date().toISOString(),
    headSha: process.env.HEAD_SHA || null,
    runId: process.env.RUN_ID || null,
    target: { database: identity.db, role: identity.role_name, serverAddressPresent: Boolean(identity.addr) },
    postgresVersion: identity.version,
    postgisVersion: postgis,
    extensions,
    migrationFilesOnDisk: files.length,
    ledgerRows: ledger.length,
    ledgerTip: ledger.slice(-1)[0] || null,
    diskTip: files.slice(-1)[0] || null,
    pendingMigrations: pending,
    ledgerEntriesMissingOnDisk: extraInLedger,
    publicTables,
    tablesWithRowLevelSecurity: rlsTables,
    pgvectorColumns: vectorColumns,
    pgcryptoDigestProbe: digest,
    verdict: pending.length === 0 && extraInLedger.length === 0 ? 'PRODUCTION_AT_MIGRATION_TIP' : 'PRODUCTION_LAGS_MIGRATION_INVENTORY'
  };

  console.log(JSON.stringify(evidence, null, 2));
  const out = path.join(__dirname, '..', 'docs', 'baseline', 'closure', 'PRODUCTION_MIGRATION_PARITY_' + evidence.measuredAt.slice(0, 10) + '.json');
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, JSON.stringify(evidence, null, 2) + '\n');
  await client.end();

  if (evidence.verdict !== 'PRODUCTION_AT_MIGRATION_TIP') {
    console.error('PARITY_FAILED ' + evidence.verdict);
    process.exit(1);
  }
})().catch((error) => {
  console.error('MEASUREMENT_FAILED ' + (error && error.message ? error.message : String(error)));
  process.exit(1);
});
