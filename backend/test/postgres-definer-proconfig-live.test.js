'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

/**
 * Live proof that migration 078 produced the intended catalog state.
 * Requires a role that can read pg_proc / pg_roles:
 *   OPSCORE_POOL_TEST_ADMIN_DATABASE_URL (falls back to the runtime URL)
 * Skips when no database URL is configured, like the other live RLS suites.
 */

const ADMIN_URL =
  process.env.OPSCORE_POOL_TEST_ADMIN_DATABASE_URL ||
  process.env.OPSCORE_POOL_TEST_DATABASE_URL ||
  process.env.DATABASE_URL ||
  '';

// Exact search_path contract per function, derived from the creating migration.
const EXPECTED_SEARCH_PATH = {
  'opscore_security.verified_tenant_context()': 'pg_catalog, opscore_security, pg_temp',
  'opscore_security.verified_rls_context()': 'pg_catalog, opscore_security, pg_temp',
  'opscore_security.spatial_features_in_viewport(double precision,double precision,double precision,double precision,integer)':
    'pg_catalog, public, opscore_security, pg_temp',
  'public.opscore_is_privileged()': 'pg_catalog, public, pg_temp',
  'public.opscore_resolve_login_candidate(text)': 'pg_catalog, public, pg_temp',
  'public.opscore_list_memberships_for_user(text)': 'pg_catalog, public, pg_temp',
  'public.opscore_resolve_session_by_token_hash(text)': 'pg_catalog, public, pg_temp',
  'public.opscore_revoke_session_by_token_hash(text)': 'pg_catalog, public, pg_temp',
  'public.opscore_count_users()': 'pg_catalog, public, pg_temp',
  'public.opscore_resolve_oidc_identity(text,text)': 'pg_catalog, public, pg_temp',
  'public.opscore_create_password_reset_token(text,text,text,timestamp with time zone)': 'pg_catalog, public, pg_temp',
  'public.opscore_validate_password_reset_token(text)': 'pg_catalog, public, pg_temp',
  'public.opscore_consume_password_reset_token(text,text)': 'pg_catalog, public, pg_temp',
  'public.opscore_attest_migration_056(text)': 'pg_catalog, public, pg_temp' ,
  'public.opscore_owner_approval_create(text,text,text,text,text,text,text,text,text,text,integer,text,text,text)': 'pg_catalog, public, pg_temp',
  'public.opscore_owner_approval_get(text,text)': 'pg_catalog, public, pg_temp',
  'public.opscore_owner_approval_expire(text,text)': 'pg_catalog, public, pg_temp',
  'public.opscore_owner_approval_decide(text,text,text,text,text)': 'pg_catalog, public, pg_temp',
  'public.opscore_owner_approval_consume(text,text,text,text,text)': 'pg_catalog, public, pg_temp',
  'public.opscore_owner_approval_fingerprint(text,text)': 'pg_catalog, public, pg_temp',
  'public.opscore_owner_approval_restore(text)': 'pg_catalog, public, pg_temp',
  'public.opscore_owner_approval_expire_sweep(text)': 'pg_catalog, public, pg_temp',
  'public.opscore_newsletter_signup(text,text,text,text,text,text)': 'pg_catalog, public, pg_temp',
  'public.opscore_newsletter_confirm(text)': 'pg_catalog, public, pg_temp',
  'public.opscore_newsletter_unsubscribe(text)': 'pg_catalog, public, pg_temp',
  'public.opscore_newsletter_worker_preflight(text)': 'pg_catalog, public, pg_temp',
  'public.opscore_newsletter_process_provider_event(text,text,text,text)': 'pg_catalog, public, pg_temp',
  'public.opscore_newsletter_claim(text,integer,text)': 'pg_catalog, public, pg_temp',
  'public.opscore_newsletter_mark_sent(text,text,text,text,text)': 'pg_catalog, public, pg_temp',
  'public.opscore_newsletter_mark_failed(text,text,text,boolean,text,text,text)': 'pg_catalog, public, pg_temp',
  'public.opscore_newsletter_suppress(text,text)': 'pg_catalog, public, pg_temp',
  'public.opscore_newsletter_unsubscribe_email(text)': 'pg_catalog, public, pg_temp',
  'public.opscore_newsletter_replay_dead_letter(text,text,text)': 'pg_catalog, public, pg_temp',
  'public.opscore_newsletter_discard_dead_letter(text,text,text)': 'pg_catalog, public, pg_temp',
};

const ALLOWLIST = {
  'opscore_security.verified_tenant_context()': ['opscore_runtime', 'opscore_auth_definer'],
  'opscore_security.verified_rls_context()': ['opscore_runtime', 'opscore_worker', 'opscore_auth_definer'],
  'opscore_security.spatial_features_in_viewport(double precision,double precision,double precision,double precision,integer)': ['opscore_runtime'],
  'public.opscore_is_privileged()': ['opscore_runtime', 'opscore_app'],
  'public.opscore_resolve_login_candidate(text)': ['opscore_runtime', 'opscore_app'],
  'public.opscore_list_memberships_for_user(text)': ['opscore_runtime', 'opscore_app'],
  'public.opscore_resolve_session_by_token_hash(text)': ['opscore_runtime', 'opscore_app'],
  'public.opscore_revoke_session_by_token_hash(text)': ['opscore_runtime', 'opscore_app'],
  'public.opscore_count_users()': ['opscore_runtime', 'opscore_app'],
  'public.opscore_resolve_oidc_identity(text,text)': ['opscore_runtime', 'opscore_app'],
  'public.opscore_create_password_reset_token(text,text,text,timestamp with time zone)': ['opscore_runtime', 'opscore_app'],
  'public.opscore_validate_password_reset_token(text)': ['opscore_runtime', 'opscore_app'],
  'public.opscore_consume_password_reset_token(text,text)': ['opscore_runtime', 'opscore_app'],
  'public.opscore_attest_migration_056(text)': ['opscore_runtime'] ,
  'public.opscore_owner_approval_create(text,text,text,text,text,text,text,text,text,text,integer,text,text,text)': ['opscore_runtime', 'opscore_app'],
  'public.opscore_owner_approval_get(text,text)': ['opscore_runtime', 'opscore_app'],
  'public.opscore_owner_approval_expire(text,text)': ['opscore_runtime', 'opscore_app'],
  'public.opscore_owner_approval_decide(text,text,text,text,text)': ['opscore_runtime', 'opscore_app'],
  'public.opscore_owner_approval_consume(text,text,text,text,text)': ['opscore_runtime', 'opscore_app'],
  'public.opscore_owner_approval_fingerprint(text,text)': ['opscore_runtime', 'opscore_app'],
  'public.opscore_owner_approval_restore(text)': ['opscore_runtime', 'opscore_app'],
  'public.opscore_owner_approval_expire_sweep(text)': ['opscore_runtime', 'opscore_app'],
  'public.opscore_newsletter_signup(text,text,text,text,text,text)': ['opscore_runtime'],
  'public.opscore_newsletter_confirm(text)': ['opscore_runtime'],
  'public.opscore_newsletter_unsubscribe(text)': ['opscore_runtime'],
  'public.opscore_newsletter_worker_preflight(text)': ['opscore_runtime'],
  'public.opscore_newsletter_process_provider_event(text,text,text,text)': ['opscore_runtime'],
  'public.opscore_newsletter_claim(text,integer,text)': ['opscore_runtime'],
  'public.opscore_newsletter_mark_sent(text,text,text,text,text)': ['opscore_runtime'],
  'public.opscore_newsletter_mark_failed(text,text,text,boolean,text,text,text)': ['opscore_runtime'],
  'public.opscore_newsletter_suppress(text,text)': ['opscore_runtime'],
  'public.opscore_newsletter_unsubscribe_email(text)': ['opscore_runtime'],
  'public.opscore_newsletter_replay_dead_letter(text,text,text)': ['opscore_runtime'],
  'public.opscore_newsletter_discard_dead_letter(text,text,text)': ['opscore_runtime'],
};

test('pg_proc.proconfig holds the exact ordered search_path for every SECURITY DEFINER function', async t => {
  if (!ADMIN_URL) {
    t.skip('OPSCORE_POOL_TEST_ADMIN_DATABASE_URL / DATABASE_URL not set — live PostgreSQL required');
    return;
  }
  let pg;
  try {
    pg = require('pg');
  } catch (_) {
    t.skip('pg module not installed in this sandbox');
    return;
  }
  const client = new pg.Client({ connectionString: ADMIN_URL });
  await client.connect();
  try {
    const catalog = await client.query(`
      SELECT n.nspname AS schema_name,
             p.proname || '(' || replace(pg_catalog.oidvectortypes(p.proargtypes), ', ', ',') || ')' AS signature,
             p.proowner::regrole::text AS owner,
             COALESCE(p.proconfig, ARRAY[]::text[]) AS config
        FROM pg_catalog.pg_proc p
        JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
       WHERE p.prosecdef = true
         AND n.nspname IN ('public', 'opscore_security')
    `);

    assert.ok(catalog.rows.length > 0, 'definer inventory must not be empty');
    assert.equal(catalog.rows.length, Object.keys(EXPECTED_SEARCH_PATH).length,
      'catalog must contain exactly the classified SECURITY DEFINER inventory');
    for (const row of catalog.rows) {
      const label = `${row.schema_name}.${row.signature}`;
      assert.ok(ALLOWLIST[label], `${label} is an unclassified SECURITY DEFINER function`);
    }

    for (const row of catalog.rows) {
      const label = `${row.schema_name}.${row.signature}`;
      const paths = row.config.filter(setting => setting.startsWith('search_path='));
      assert.equal(paths.length, 1, `${label} must pin exactly one search_path, found ${paths.length}`);
      const parts = paths[0].replace('search_path=', '').split(',').map(part => part.trim());
      assert.equal(parts[0], 'pg_catalog', `${label} must resolve pg_catalog first`);
      assert.equal(parts.at(-1), 'pg_temp', `${label} must place pg_temp last`);
      const publicIndex = parts.indexOf('public');
      if (publicIndex !== -1) {
        assert.ok(publicIndex > 0 && publicIndex < parts.length - 1, `${label} places public out of order`);
      }
      if (EXPECTED_SEARCH_PATH[label]) {
        assert.deepEqual(parts, EXPECTED_SEARCH_PATH[label].split(',').map(p => p.trim()),
          `${label} drifted from its creating migration`);
      }
    }

    for (const signature of Object.keys(EXPECTED_SEARCH_PATH)) {
      const found = catalog.rows.some(row => `${row.schema_name}.${row.signature}` === signature);
      assert.ok(found, `${signature} must exist as SECURITY DEFINER`);
    }

    const spatial = catalog.rows.find(row => `${row.schema_name}.${row.signature}`.startsWith('opscore_security.spatial_features_in_viewport'));
    assert.ok(spatial, 'spatial viewport function must exist');
    assert.equal(spatial.owner, 'opscore_auth_definer', 'spatial SECURITY DEFINER must be owned by the dedicated non-login definer');
    assert.ok(spatial.config.includes('row_security=off'), 'spatial viewport must pin row_security=off');

    const newsletterFunctions = catalog.rows.filter(row => row.signature.startsWith('opscore_newsletter_'));
    assert.equal(newsletterFunctions.length, 12, 'all twelve newsletter SECURITY DEFINER helpers must be inventoried');
    for (const row of newsletterFunctions) {
      assert.ok(row.config.includes('row_security=off'),
        `${row.schema_name}.${row.signature} must pin row_security=off`);
    }

    const attest = catalog.rows.find(row => `${row.schema_name}.${row.signature}` === 'public.opscore_attest_migration_056(text)');
    assert.ok(attest && attest.config.includes('row_security=off'), 'attestation function must pin row_security=off');

    const grants = await client.query(`
      SELECT n.nspname AS schema_name,
             p.proname || '(' || replace(pg_catalog.oidvectortypes(p.proargtypes), ', ', ',') || ')' AS signature,
             p.proowner::regrole::text AS owner,
             r.rolname AS grantee
        FROM pg_catalog.pg_proc p
        JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
        CROSS JOIN LATERAL pg_catalog.aclexplode(COALESCE(p.proacl, pg_catalog.acldefault('f', p.proowner))) AS acl
        JOIN pg_catalog.pg_roles r ON r.oid = acl.grantee
       WHERE p.prosecdef = true
         AND n.nspname IN ('public', 'opscore_security')
         AND acl.privilege_type = 'EXECUTE'
    `);

    for (const row of grants.rows) {
      const label = `${row.schema_name}.${row.signature}`;
      assert.ok(ALLOWLIST[label], `${label} has a direct EXECUTE grant but is not classified`);
      assert.ok(row.grantee === row.owner || ALLOWLIST[label].includes(row.grantee),
        `${row.grantee} holds EXECUTE on ${label} outside the allowlist/owner`);
    }

    const effective = await client.query(`
      SELECT n.nspname AS schema_name,
             p.proname || '(' || replace(pg_catalog.oidvectortypes(p.proargtypes), ', ', ',') || ')' AS signature,
             p.proowner::regrole::text AS owner,
             r.rolname AS role_name,
             pg_catalog.has_function_privilege(r.oid, p.oid, 'EXECUTE') AS can_execute
        FROM pg_catalog.pg_proc p
        JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
        CROSS JOIN pg_catalog.pg_roles r
       WHERE p.prosecdef = true
         AND n.nspname IN ('public', 'opscore_security')
         AND left(r.rolname, 8) = 'opscore_'
    `);
    for (const row of effective.rows) {
      if (row.role_name === row.owner) continue;
      const label = `${row.schema_name}.${row.signature}`;
      const permitted = ALLOWLIST[label]?.includes(row.role_name) === true;
      assert.equal(row.can_execute, permitted,
        `${row.role_name} effective EXECUTE on ${label} must be ${permitted}`);
    }

    const migratorExists = await client.query("SELECT EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'opscore_migrator') AS exists");
    const migratorBoundary = await client.query(`
      SELECT r.rolinherit,
             r.rolbypassrls,
             membership.inherit_option,
             membership.set_option,
             pg_catalog.pg_has_role(r.oid, owner_role.oid, 'SET') AS can_set_owner,
             pg_catalog.has_function_privilege(r.oid, p.oid, 'EXECUTE') AS can_execute_spatial_definer
        FROM pg_catalog.pg_roles r
        JOIN pg_catalog.pg_roles owner_role ON owner_role.rolname = 'neondb_owner'
        JOIN pg_catalog.pg_auth_members membership
          ON membership.member = r.oid AND membership.roleid = owner_role.oid
        JOIN pg_catalog.pg_proc p
          ON p.oid = 'opscore_security.spatial_features_in_viewport(double precision,double precision,double precision,double precision,integer)'::pg_catalog.regprocedure
       WHERE r.rolname = 'opscore_migrator'
    `);
    if (migratorExists.rows[0].exists) {
      assert.equal(migratorBoundary.rows.length, 1, 'existing migrator must have an explicit SET-only neondb_owner membership');
      const role = migratorBoundary.rows[0];
      assert.equal(role.rolinherit, false, 'migration login must be NOINHERIT');
      assert.equal(role.rolbypassrls, false, 'migration login must not bypass tenant RLS outside explicit SET ROLE');
      assert.equal(role.inherit_option, false, 'owner membership must not inherit privileges');
      assert.equal(role.set_option, true, 'migration login must retain explicit SET ROLE capability');
      assert.equal(role.can_set_owner, true, 'migration login must be able to SET ROLE to the owner');
      assert.equal(role.can_execute_spatial_definer, false,
        'migration login must not inherit SECURITY DEFINER EXECUTE in its login context');
    }

    const publicAcl = await client.query(`
      SELECT count(*)::int AS n
        FROM pg_catalog.pg_proc p
        JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
        CROSS JOIN LATERAL pg_catalog.aclexplode(COALESCE(p.proacl, pg_catalog.acldefault('f', p.proowner))) AS acl
       WHERE p.prosecdef = true
         AND n.nspname IN ('public', 'opscore_security')
         AND acl.grantee = 0
         AND acl.privilege_type = 'EXECUTE'
    `);
    assert.equal(publicAcl.rows[0].n, 0, 'PUBLIC must hold EXECUTE on no SECURITY DEFINER function');

    const negatives = await client.query(`
      SELECT
        (SELECT count(*)::int FROM pg_catalog.pg_proc p
          CROSS JOIN LATERAL pg_catalog.aclexplode(COALESCE(p.proacl, pg_catalog.acldefault('f', p.proowner))) AS acl
          JOIN pg_catalog.pg_roles r ON r.oid = acl.grantee
         WHERE p.oid = 'public.opscore_create_password_reset_token(text,text,text,timestamptz)'::regprocedure
           AND acl.privilege_type = 'EXECUTE'
           AND r.rolname = 'opscore_worker') AS worker_can_reset,
        (SELECT count(*)::int FROM pg_catalog.pg_proc p
          CROSS JOIN LATERAL pg_catalog.aclexplode(COALESCE(p.proacl, pg_catalog.acldefault('f', p.proowner))) AS acl
          JOIN pg_catalog.pg_roles r ON r.oid = acl.grantee
         WHERE p.oid = 'opscore_security.verified_rls_context()'::regprocedure
           AND acl.privilege_type = 'EXECUTE'
           AND r.rolname = 'opscore_app') AS app_can_verify
    `);
    assert.equal(negatives.rows[0].worker_can_reset, 0, 'opscore_worker must not mint password reset tokens');
    assert.equal(negatives.rows[0].app_can_verify, 0, 'opscore_app must not execute the signed-context verifier');
  } finally {
    await client.end();
  }
});
