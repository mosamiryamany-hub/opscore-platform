-- 078: Close residual SECURITY DEFINER grant / search_path gaps with an explicit
-- per-function, per-role EXECUTE allowlist instead of a blanket grant.
--
-- Idempotent. Creates no new DEFINER surface. Fail-closed on unclassified functions.
-- Every expectation below is derived from the migration that created the function;
-- no gate or contract is relaxed here.
--
--  063/066  opscore_security.verified_tenant_context()      -> pg_catalog, opscore_security, pg_temp
--  071      opscore_security.verified_rls_context()         -> pg_catalog, opscore_security, pg_temp
--  075      opscore_security.spatial_features_in_viewport() -> pg_catalog, public, opscore_security, pg_temp
--                                                              + row_security = off (PostGIS lives in public)
--  043/064/071 public.opscore_is_privileged()               -> pg_catalog, public, pg_temp
--  058      public auth plane (9 functions)                 -> pg_catalog, public, pg_temp
--  057      public.opscore_attest_migration_056(text)       -> pg_catalog, public, pg_temp + row_security = off
--
-- Roles come from real callers only:
--  opscore_runtime      tenant HTTP / RLS policies / spatial viewport / auth plane (056)
--  opscore_worker       webhook + sync workers (077)
--  opscore_auth_definer SECURITY DEFINER helper trio (071 section 354)
--  opscore_app          legacy auth plane grants (023/036/043/045/052); absent in new installs

DO $migration$
DECLARE
  fn record;
  entry record;
  role_name text;
  role_exists boolean;
  exec_holders text[];
  pinned text;
  classified integer := 0;
  unclassified integer := 0;
BEGIN
  FOR fn IN
    SELECT n.nspname AS schema_name,
           p.proname AS function_name,
           pg_catalog.pg_get_function_identity_arguments(p.oid) AS args,
           COALESCE((
             SELECT array_agg(cfg ORDER BY cfg)
               FROM pg_catalog.unnest(COALESCE(p.proconfig, ARRAY[]::text[])) AS cfg
              WHERE cfg LIKE 'search_path=%'
           ), ARRAY[]::text[]) AS search_path_config
      FROM pg_catalog.pg_proc p
      JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
     WHERE p.prosecdef = true
       AND n.nspname IN ('public', 'opscore_security')
     ORDER BY n.nspname, p.proname
  LOOP
    SELECT a.schema_name, a.function_name, a.expected_search_path, a.allowed_roles, a.row_security_off
      INTO entry
      FROM (VALUES
        ('opscore_security', 'verified_tenant_context',       'pg_catalog, opscore_security, pg_temp',               ARRAY['opscore_runtime'],                      false),
        ('opscore_security', 'verified_rls_context',          'pg_catalog, opscore_security, pg_temp',               ARRAY['opscore_runtime', 'opscore_worker'],     false),
        ('opscore_security', 'spatial_features_in_viewport',  'pg_catalog, public, opscore_security, pg_temp',       ARRAY['opscore_runtime'],                      true),
        ('public', 'opscore_is_privileged',                   'pg_catalog, public, pg_temp',                         ARRAY['opscore_runtime', 'opscore_app'],        false),
        ('public', 'opscore_resolve_login_candidate',         'pg_catalog, public, pg_temp',                         ARRAY['opscore_runtime', 'opscore_app'],        false),
        ('public', 'opscore_list_memberships_for_user',       'pg_catalog, public, pg_temp',                         ARRAY['opscore_runtime', 'opscore_app'],        false),
        ('public', 'opscore_resolve_session_by_token_hash',   'pg_catalog, public, pg_temp',                         ARRAY['opscore_runtime', 'opscore_app'],        false),
        ('public', 'opscore_revoke_session_by_token_hash',    'pg_catalog, public, pg_temp',                         ARRAY['opscore_runtime', 'opscore_app'],        false),
        ('public', 'opscore_count_users',                     'pg_catalog, public, pg_temp',                         ARRAY['opscore_runtime', 'opscore_app'],        false),
        ('public', 'opscore_resolve_oidc_identity',           'pg_catalog, public, pg_temp',                         ARRAY['opscore_runtime', 'opscore_app'],        false),
        ('public', 'opscore_create_password_reset_token',     'pg_catalog, public, pg_temp',                         ARRAY['opscore_runtime', 'opscore_app'],        false),
        ('public', 'opscore_validate_password_reset_token',   'pg_catalog, public, pg_temp',                         ARRAY['opscore_runtime', 'opscore_app'],        false),
        ('public', 'opscore_consume_password_reset_token',    'pg_catalog, public, pg_temp',                         ARRAY['opscore_runtime', 'opscore_app'],        false),
        ('public', 'opscore_attest_migration_056',            'pg_catalog, public, pg_temp',                         ARRAY['opscore_runtime'],                      true)
      ) AS a(schema_name, function_name, expected_search_path, allowed_roles, row_security_off)
     WHERE a.schema_name = fn.schema_name
       AND a.function_name = fn.function_name;

    IF NOT FOUND THEN
      unclassified := unclassified + 1;
      EXECUTE format('REVOKE ALL ON FUNCTION %I.%I(%s) FROM PUBLIC',
                     fn.schema_name, fn.function_name, fn.args);
      RAISE WARNING 'OPSC_DEFINER_FUNCTION_UNCLASSIFIED: %.%(%) — PUBLIC execute revoked, no runtime grant issued',
                    fn.schema_name, fn.function_name, fn.args;
      CONTINUE;
    END IF;
    classified := classified + 1;

    -- 1. Pin search_path to the exact contract of the creating migration.
    EXECUTE format('ALTER FUNCTION %I.%I(%s) SET search_path TO %s',
                   fn.schema_name, fn.function_name, fn.args, entry.expected_search_path);
    IF entry.row_security_off THEN
      EXECUTE format('ALTER FUNCTION %I.%I(%s) SET row_security = off',
                     fn.schema_name, fn.function_name, fn.args);
    END IF;

    -- 2. Never inherit EXECUTE from PUBLIC.
    EXECUTE format('REVOKE ALL ON FUNCTION %I.%I(%s) FROM PUBLIC',
                   fn.schema_name, fn.function_name, fn.args);

    -- 3. Strip EXECUTE from every opscore_* role that is not on this row's allowlist.
    --    This matches history: migrations 023/043/056/057/063/071/075/077 never granted
    --    these functions to any other application role, so nothing loses access it had.
    FOR role_name IN
      SELECT DISTINCT r.rolname
        FROM pg_catalog.pg_roles r
       WHERE r.rolname LIKE 'opscore\_%'
         AND NOT (r.rolname = ANY (entry.allowed_roles))
    LOOP
      EXECUTE format('REVOKE ALL ON FUNCTION %I.%I(%s) FROM %I',
                     fn.schema_name, fn.function_name, fn.args, role_name);
    END LOOP;

    -- 4. Grant only the allowlisted roles that actually exist.
    FOREACH role_name IN ARRAY entry.allowed_roles
    LOOP
      EXECUTE 'SELECT EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = $1)'
         INTO role_exists
        USING role_name;
      IF role_exists THEN
        EXECUTE format('GRANT EXECUTE ON FUNCTION %I.%I(%s) TO %I',
                       fn.schema_name, fn.function_name, fn.args, role_name);
      END IF;
    END LOOP;

    -- 5. Prove the row: exact ordered search_path, no PUBLIC execute, allowlisted grantees only.
    SELECT string_agg(cfg, ',') INTO pinned
      FROM pg_catalog.pg_proc p
      JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
     CROSS JOIN LATERAL pg_catalog.unnest(COALESCE(p.proconfig, ARRAY[]::text[])) AS cfg
     WHERE n.nspname = fn.schema_name
       AND p.proname = fn.function_name
       AND pg_catalog.pg_get_function_identity_arguments(p.oid) = fn.args
       AND cfg LIKE 'search_path=%';

    IF pinned IS DISTINCT FROM 'search_path=' || entry.expected_search_path THEN
      RAISE EXCEPTION 'OPSC_DEFINER_SEARCH_PATH_PIN_FAILED: %.%(%) expected [search_path=%] got [%]',
        fn.schema_name, fn.function_name, fn.args, entry.expected_search_path, COALESCE(pinned, '<none>');
    END IF;

    SELECT COALESCE(array_agg(DISTINCT r.rolname ORDER BY r.rolname), ARRAY[]::text[])
      INTO exec_holders
      FROM pg_catalog.pg_proc p
      JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
      CROSS JOIN LATERAL pg_catalog.aclexplode(p.proacl) AS acl
      JOIN pg_catalog.pg_roles r ON r.oid = acl.grantee
     WHERE n.nspname = fn.schema_name
       AND p.proname = fn.function_name
       AND pg_catalog.pg_get_function_identity_arguments(p.oid) = fn.args
       AND acl.privilege_type = 'EXECUTE';

    IF EXISTS (
      SELECT 1
        FROM pg_catalog.pg_proc p
        CROSS JOIN LATERAL pg_catalog.aclexplode(COALESCE(p.proacl, ARRAY[]::aclitem[])) AS acl
       WHERE p.oid = format('%I.%I(%s)', fn.schema_name, fn.function_name, fn.args)::regprocedure
         AND acl.grantee = 0
         AND acl.privilege_type = 'EXECUTE'
    ) THEN
      RAISE EXCEPTION 'OPSC_DEFINER_ACL_GRANTS_PUBLIC: %.%(%)', fn.schema_name, fn.function_name, fn.args;
    END IF;

    FOREACH role_name IN ARRAY entry.allowed_roles
    LOOP
      IF EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = role_name)
         AND NOT has_function_privilege(role_name, format('%I.%I(%s)', fn.schema_name, fn.function_name, fn.args), 'EXECUTE') THEN
        RAISE EXCEPTION 'OPSC_DEFINER_ALLOWLISTED_GRANT_MISSING: % lacks EXECUTE on %.%(%)',
          role_name, fn.schema_name, fn.function_name, fn.args;
      END IF;
    END LOOP;

    FOREACH role_name IN ARRAY exec_holders
    LOOP
      IF role_name LIKE 'opscore\_%' AND NOT (role_name = ANY (entry.allowed_roles)) THEN
        RAISE EXCEPTION 'OPSC_DEFINER_GRANT_OUTSIDE_ALLOWLIST: % holds EXECUTE on %.%(%)',
          role_name, fn.schema_name, fn.function_name, fn.args;
      END IF;
    END LOOP;
  END LOOP;

  IF classified + unclassified <> (
       SELECT count(*) FROM pg_catalog.pg_proc p
         JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
        WHERE p.prosecdef = true AND n.nspname IN ('public', 'opscore_security')
     ) THEN
    RAISE EXCEPTION 'OPSC_DEFINER_ALLOWLIST_COVERAGE_GAP';
  END IF;

  IF classified = 0 THEN
    RAISE EXCEPTION 'OPSC_DEFINER_ALLOWLIST_NOT_APPLIED: no SECURITY DEFINER function matched the allowlist';
  END IF;

  RAISE NOTICE 'OPSC_DEFINER_ALLOWLIST_APPLIED classified=% unclassified=%', classified, unclassified;
END
$migration$;
