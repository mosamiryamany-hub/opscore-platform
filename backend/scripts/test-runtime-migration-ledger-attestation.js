'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { Client } = require('pg');

const MIGRATION_056 = path.resolve(__dirname, '..', 'sql', 'postgres', '056_runtime_auth_definer_function_grants.sql');
const MIGRATION_DIR = path.resolve(__dirname, '..', 'sql', 'postgres');

function latestMigrationFilename() {
  const names = fs.readdirSync(MIGRATION_DIR)
    .filter(name => /^\d{3}_[a-z0-9_]+\.sql$/i.test(name))
    .sort();
  if (!names.length) throw new Error('POSTGRES_MIGRATION_DIRECTORY_EMPTY');
  return names[names.length - 1];
}
const FUNCTION_NAME = 'public.opscore_attest_migration_056';
const FUNCTION_SIGNATURE = 'public.opscore_attest_migration_056(text)';

function sha256File(filePath) {
  return crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
}

function safeCode(error) {
  const code = String(error && error.code || '');
  return /^[0-9A-Z]{5}$/.test(code) ? code : 'MIGRATION_LEDGER_ATTESTATION_TEST_FAILED';
}

async function main() {
  const rawUrl = String(process.env.OPSC_PG_ACCEPTANCE_URL || '').trim();
  if (!rawUrl) throw new Error('OPSC_PG_ACCEPTANCE_URL_REQUIRED');

  const parsed = new URL(rawUrl);
  if (!['postgres:', 'postgresql:'].includes(parsed.protocol)) {
    throw new Error('OPSC_PG_ACCEPTANCE_URL_PROTOCOL_INVALID');
  }

  const client = new Client({
    connectionString: rawUrl,
    application_name: 'opscore-runtime-migration-ledger-attestation-test',
    connectionTimeoutMillis: 7000,
    statement_timeout: 10000,
    query_timeout: 12000
  });

  let connected = false;
  let transactionOpen = false;
  const report = {
    schemaVersion: 'opscore.runtime-migration-ledger-attestation-test.v1',
    status: 'FAIL',
    writeOperations: 0,
    databaseName: decodeURIComponent(parsed.pathname.replace(/^\/+/, '')) || null,
    runtimeRole: null,
    checks: []
  };

  const add = (id, passed, detail = null) => {
    report.checks.push({
      id,
      status: passed ? 'PASS' : 'FAIL',
      ...(detail ? { detail: String(detail).slice(0, 96) } : {})
    });
    if (!passed) throw new Error(id.toUpperCase() + '_FAILED');
  };

  try {
    await client.connect();
    connected = true;
    await client.query('BEGIN READ ONLY');
    transactionOpen = true;

    const identity = (await client.query(
      "SELECT current_database() AS database_name, current_user AS current_user, session_user AS session_user, current_setting('transaction_read_only') AS transaction_read_only, current_setting('server_version') AS server_version"
    )).rows[0];

    report.runtimeRole = identity.current_user;
    add('runtime_login_identity',
      identity.current_user === 'opscore_runtime' &&
      identity.session_user === 'opscore_runtime' &&
      identity.transaction_read_only === 'on' &&
      /^18\./.test(identity.server_version));

    const catalog = (await client.query(`
      SELECT
        c.relrowsecurity AS ledger_rls_enabled,
        c.relforcerowsecurity AS ledger_force_rls,
        has_table_privilege(current_user, c.oid, 'SELECT') AS runtime_can_select_ledger,
        p.prosecdef AS security_definer,
        owner_role.rolname AS function_owner,
        owner_role.rolbypassrls AS owner_bypasses_rls,
        has_function_privilege(current_user, p.oid, 'EXECUTE') AS runtime_can_execute,
        EXISTS (
          SELECT 1 FROM aclexplode(COALESCE(p.proacl, acldefault('f', p.proowner))) acl
          WHERE acl.grantee = 0 AND acl.privilege_type = 'EXECUTE'
        ) AS public_can_execute,
        EXISTS (
          SELECT 1 FROM unnest(COALESCE(p.proconfig, ARRAY[]::text[])) AS settings(setting_value)
          WHERE settings.setting_value ILIKE 'search_path=%'
            AND settings.setting_value ILIKE '%pg_catalog%'
            AND settings.setting_value ILIKE '%public%'
            AND settings.setting_value ILIKE '%pg_temp%'
        ) AS search_path_pinned,
        EXISTS (
          SELECT 1 FROM unnest(COALESCE(p.proconfig, ARRAY[]::text[])) AS settings(setting_value)
          WHERE settings.setting_value = 'row_security=off'
        ) AS row_security_disabled
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
      JOIN pg_proc p ON p.oid = to_regprocedure($1)
      JOIN pg_roles owner_role ON owner_role.oid = p.proowner
      WHERE n.nspname = 'public' AND c.relname = 'schema_migrations'
    `, [FUNCTION_SIGNATURE])).rows[0];

    add('ledger_remains_forced_rls',
      catalog && catalog.ledger_rls_enabled === true && catalog.ledger_force_rls === true);
    add('runtime_cannot_select_migration_ledger',
      catalog && catalog.runtime_can_select_ledger === false);
    add('restricted_security_definer_contract',
      catalog &&
      catalog.security_definer === true &&
      catalog.function_owner === 'neondb_owner' &&
      catalog.owner_bypasses_rls === true &&
      catalog.runtime_can_execute === true &&
      catalog.public_can_execute === false &&
      catalog.search_path_pinned === true &&
      catalog.row_security_disabled === true);

    const expectedDigest = sha256File(MIGRATION_056);
    const attestation = (await client.query(
      `SELECT migration_056_recorded, migration_056_hash_matches, latest_filename, migration_count
         FROM ${FUNCTION_NAME}($1)`,
      [expectedDigest]
    )).rows[0];

    add('migration_056_source_hash_matches',
      attestation &&
      attestation.migration_056_recorded === true &&
      attestation.migration_056_hash_matches === true &&
      attestation.latest_filename === latestMigrationFilename() &&
      Number(attestation.migration_count) >= 58);

    const newsletterDefinerNames = [
      'opscore_newsletter_signup',
      'opscore_newsletter_confirm',
      'opscore_newsletter_unsubscribe',
      'opscore_newsletter_worker_preflight',
      'opscore_newsletter_claim',
      'opscore_newsletter_mark_sent',
      'opscore_newsletter_mark_failed',
      'opscore_newsletter_suppress',
      'opscore_newsletter_process_provider_event',
      'opscore_newsletter_unsubscribe_email',
      'opscore_newsletter_replay_dead_letter',
      'opscore_newsletter_discard_dead_letter'
    ];
    const definerPaths = (await client.query(
      `SELECT count(*)::integer AS total,
              count(*) FILTER (WHERE EXISTS (
                SELECT 1 FROM unnest(COALESCE(p.proconfig, ARRAY[]::text[])) AS settings(setting_value)
                WHERE settings.setting_value = 'search_path=pg_catalog, public, pg_temp'
              ))::integer AS pinned,
              count(*) FILTER (WHERE p.proname = ANY($1::text[]))::integer AS newsletter_total,
              count(*) FILTER (WHERE p.proname = ANY($1::text[]) AND EXISTS (
                SELECT 1 FROM unnest(COALESCE(p.proconfig, ARRAY[]::text[])) AS settings(setting_value)
                WHERE settings.setting_value = 'search_path=pg_catalog, public, pg_temp'
              ))::integer AS newsletter_pinned
         FROM pg_proc p
         JOIN pg_namespace n ON n.oid = p.pronamespace
        WHERE n.nspname = 'public' AND p.prosecdef`,
      [newsletterDefinerNames]
    )).rows[0];
    // Every public SECURITY DEFINER must pin search_path. Keep the 19-function
    // baseline intact and explicitly require all 10 newsletter definer functions
    // added across migrations 129 and 130, rather than hard-coding a stale total.
    add('all_public_security_definer_paths_pinned',
      Number(definerPaths.total) >= 19 + newsletterDefinerNames.length &&
      Number(definerPaths.total) === Number(definerPaths.pinned) &&
      Number(definerPaths.newsletter_total) === newsletterDefinerNames.length &&
      Number(definerPaths.newsletter_pinned) === newsletterDefinerNames.length);

    const otherCaller = (await client.query(
      "SELECT pg_has_role(current_user, 'neondb_owner', 'MEMBER') AS runtime_is_neondb_owner_member"
    )).rows[0];
    add('runtime_has_no_owner_membership', otherCaller.runtime_is_neondb_owner_member === false);

    report.status = 'PASS';
  } catch (error) {
    report.status = 'FAIL';
    report.reasonCode = safeCode(error);
  } finally {
    if (transactionOpen) {
      try { await client.query('ROLLBACK'); }
      catch { report.rollbackFailed = true; report.status = 'FAIL'; }
    }
    if (connected) {
      try { await client.end(); }
      catch { report.connectionCloseFailed = true; report.status = 'FAIL'; }
    }
  }

  process.stdout.write(JSON.stringify(report, null, 2) + '\n');
  if (report.status !== 'PASS') process.exitCode = 1;
}

main().catch(() => {
  process.stdout.write(JSON.stringify({
    schemaVersion: 'opscore.runtime-migration-ledger-attestation-test.v1',
    status: 'FAIL',
    writeOperations: 0,
    reasonCode: 'MIGRATION_LEDGER_ATTESTATION_TEST_FAILED'
  }, null, 2) + '\n');
  process.exitCode = 1;
});
