'use strict';
// Team-1 acceptance bootstrap: creates the disposable PostgreSQL 18 acceptance
// database, the operational roles required by migrations 063/071/075/082 and
// applies the schema subset used by the team-1 evidence tests.
// No secrets are read, written or logged.
const fs = require('node:fs');
const path = require('node:path');
const { Client } = require('pg');

const ADMIN_URL = process.env.OPSC_T1_ADMIN_URL;
const DB = process.env.OPSC_T1_DB || 'opscore_t1_acceptance';
const FILES = (process.env.OPSC_T1_MIGRATIONS ||
  '000_canonical_schema.sql,063_signed_tenant_context_verifier.sql,071_signed_rls_context_all_access_modes.sql,075_signed_rls_spatial_viewport_query.sql,082_revoke_public_execute_on_app_functions.sql,084_transaction_only_signed_rls_context.sql,085_foreign_key_covering_indexes.sql')
  .split(',').map(s => s.trim()).filter(Boolean);

const ROLES = ['opscore_owner', 'opscore_auth_definer', 'opscore_migrator', 'opscore_runtime', 'opscore_app', 'opscore_worker', 'opscore_public_helper', 'opscore_helper', 'opscore_reader', 'neondb_owner'];

function withDb(url, db) {
  const u = new URL(url);
  u.pathname = '/' + db;
  return u.toString();
}

(async () => {
  if (!ADMIN_URL) { console.error('OPSC_T1_ADMIN_URL missing'); process.exit(2); }
  const admin = new Client({ connectionString: ADMIN_URL });
  await admin.connect();
  await admin.query(`drop database if exists ${DB}`);
  await admin.query(`create database ${DB}`);
  for (const r of ROLES) {
    const exists = await admin.query('select 1 from pg_roles where rolname=$1', [r]);
    if (!exists.rowCount) await admin.query(`create role ${r} nologin`);
  }
  await admin.end();

  const root = path.resolve(__dirname, '..', 'sql', 'postgres');
  let errors = 0;
  let last = null;
  for (const f of FILES) {
    const p = path.join(root, f);
    if (!fs.existsSync(p)) { console.log(`MISSING ${f}`); errors += 1; continue; }
    // fresh connection per migration: a failed statement must not poison the next file
    const c = new Client({ connectionString: withDb(ADMIN_URL, DB) });
    await c.connect();
    try {
      if (f.startsWith('000_')) {
        await c.query('create extension if not exists pgcrypto');
        await c.query('create extension if not exists pg_stat_statements');
      }
      await c.query(fs.readFileSync(p, 'utf8'));
      console.log(`APPLIED ${f}`);
    } catch (e) {
      errors += 1;
      console.log(`FAILED ${f} :: ${String(e.message).slice(0, 160)}`);
    }
    last = c;
    await c.end();
  }
  const c = new Client({ connectionString: withDb(ADMIN_URL, DB) });
  await c.connect();
  const m = await c.query(`select
      (select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace where c.relkind='r' and n.nspname='public') as tables,
      (select count(*) from pg_constraint where contype='f' and connamespace='public'::regnamespace) as fks,
      (select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname not in ('pg_catalog','information_schema')) as funcs`);
  console.log('MEASURED ' + JSON.stringify(m.rows[0]));
  await c.end();
  console.log(`BOOTSTRAP_ERRORS=${errors}`);
  process.exit(errors ? 1 : 0);
})().catch(e => { console.error('BOOTSTRAP_FATAL ' + e.message); process.exit(3); });
