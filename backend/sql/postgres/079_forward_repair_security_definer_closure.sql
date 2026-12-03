-- 079: Forward repair of the strict SECURITY DEFINER EXECUTE/search_path closure.
-- per-function, per-role EXECUTE allowlist instead of a blanket grant.
--
-- Idempotent. Creates no new DEFINER surface. Fail-closed on unclassified functions.
-- Every expectation is the one the creating migration declared; no gate is relaxed.
--
--  063/066  opscore_security.verified_tenant_context()      -> pg_catalog, opscore_security, pg_temp
--  071      opscore_security.verified_rls_context()         -> pg_catalog, opscore_security, pg_temp
--  075      opscore_security.spatial_features_in_viewport() -> pg_catalog, public, opscore_security, pg_temp
--                                                              + row_security = off
--                                                              (body resolves public.ST_MakeEnvelope /
--                                                               public.ST_Intersects, geometry is public)
--  043/064/071 public.opscore_is_privileged()               -> pg_catalog, public, pg_temp
--  058      public auth plane (9 functions)                 -> pg_catalog, public, pg_temp
--  057      public.opscore_attest_migration_056(text)       -> pg_catalog, public, pg_temp + row_security = off
--
-- Roles come from real callers only (023/035/036/043/052/056/057/063/071/075/077):
--  opscore_runtime      tenant HTTP + RLS policies + spatial viewport + auth plane (056)
--  opscore_worker       webhook / sync workers (077)
--  opscore_auth_definer owner of the 075 SECURITY DEFINER body, which calls the verifier
--                        with the definer's own privileges (a direct caller, not a bypass)
--  opscore_app          legacy auth-plane grants (023/036/043/045/052); absent in new installs
--
-- Signature text is built with pg_catalog.oidvectortypes(proargtypes) — argument TYPES only.
-- pg_get_function_identity_arguments() can carry argument names on PostgreSQL 18 and is
-- therefore unusable inside ALTER/REVOKE/GRANT statements.

-- The self-hosted migration login is a member of neondb_owner only so it can
-- explicitly SET ROLE for DDL. It must not inherit the owner's SECURITY DEFINER
-- EXECUTE grants in its own login context, otherwise the effective-ACL allowlist
-- below correctly sees a privilege leak on opscore_migrator.
DO $migrator_role_boundary$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'opscore_migrator') THEN
    IF current_user NOT IN ('neondb_owner', 'postgres') THEN
      RAISE EXCEPTION 'OPSC_MIGRATOR_ROLE_BOUNDARY_OWNER_REQUIRED';
    END IF;
    -- The boundary mutation needs CREATEROLE. Least-privilege deployment owners
    -- (self-hosted neondb_owner) legitimately lack it; the init script already
    -- established the same boundary there, and the assertions below still fail
    -- closed if the effective state does not match the contract.
    -- CREATEROLE alone is not enough on PostgreSQL 16+: altering a role also needs
    -- ADMIN OPTION on it. Superusers pass pg_has_role unconditionally.
    IF pg_catalog.pg_has_role(current_user, 'opscore_migrator', 'MEMBER WITH ADMIN OPTION') THEN
      EXECUTE 'ALTER ROLE opscore_migrator NOINHERIT';
      EXECUTE 'GRANT neondb_owner TO opscore_migrator WITH INHERIT FALSE, SET TRUE';
    END IF;
    IF (SELECT r.rolinherit FROM pg_catalog.pg_roles r WHERE r.rolname = 'opscore_migrator') IS DISTINCT FROM false THEN
      RAISE EXCEPTION 'OPSC_MIGRATOR_ROLE_MUST_NOT_INHERIT';
    END IF;
    IF NOT EXISTS (
      SELECT 1
        FROM pg_catalog.pg_auth_members membership
        JOIN pg_catalog.pg_roles granted ON granted.oid = membership.roleid
        JOIN pg_catalog.pg_roles member ON member.oid = membership.member
       WHERE granted.rolname = 'neondb_owner'
         AND member.rolname = 'opscore_migrator'
         AND membership.inherit_option IS FALSE
         AND membership.set_option IS TRUE
    ) THEN
      RAISE EXCEPTION 'OPSC_MIGRATOR_OWNER_MEMBERSHIP_OPTIONS_INVALID';
    END IF;
  END IF;
END
$migrator_role_boundary$;


DO $migration$
DECLARE
  fn record;
  entry record;
  role_name text;
  role_exists boolean;
  exec_holders text[];
  pinned text;
  fn_signature text;
  classified integer := 0;
  unclassified integer := 0;
BEGIN
  FOR fn IN
    SELECT p.oid AS function_oid,
           n.nspname AS schema_name,
           p.proname AS function_name,
           pg_catalog.oidvectortypes(p.proargtypes) AS arg_types,
           p.proacl AS function_acl,
           owner_role.rolname AS owner_role
      FROM pg_catalog.pg_proc p
      JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
      JOIN pg_catalog.pg_roles owner_role ON owner_role.oid = p.proowner
     WHERE p.prosecdef = true
       AND n.nspname IN ('public', 'opscore_security')
     ORDER BY n.nspname, p.proname
  LOOP
    -- Function ownership is heterogeneous: legacy objects belong to the migration
    -- owner, hardened ones to the SECURITY DEFINER role. Act as each function's
    -- own owner so the DDL below is authorised on every deployment without
    -- depending on an environment-specific role name.
    IF fn.owner_role IS DISTINCT FROM current_user THEN
      EXECUTE pg_catalog.format('SET LOCAL ROLE %I', fn.owner_role);
    END IF;
    fn_signature := format('%I.%I(%s)', fn.schema_name, fn.function_name, fn.arg_types);

    SELECT a.schema_name, a.function_name, a.expected_search_path, a.allowed_roles, a.row_security_off
      INTO entry
      FROM (VALUES
        ('opscore_security', 'verified_tenant_context',       'pg_catalog, opscore_security, pg_temp',               ARRAY['opscore_runtime', 'opscore_auth_definer'], false),
        ('opscore_security', 'verified_rls_context',          'pg_catalog, opscore_security, pg_temp',               ARRAY['opscore_runtime', 'opscore_worker', 'opscore_auth_definer'], false),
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
      EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', fn_signature);

      -- Unknown SECURITY DEFINER functions receive no application-role EXECUTE.
      -- The function owner remains the only role allowed to execute its own body.
      FOR role_name IN
        SELECT r.rolname
          FROM pg_catalog.pg_roles r
         WHERE left(r.rolname, 8) = 'opscore_'
           AND r.rolname <> fn.owner_role
         ORDER BY r.rolname
      LOOP
        EXECUTE format('REVOKE ALL ON FUNCTION %s FROM %I', fn_signature, role_name);
      END LOOP;

      IF EXISTS (
        SELECT 1
          FROM pg_catalog.pg_proc p
          CROSS JOIN LATERAL pg_catalog.aclexplode(
            COALESCE(p.proacl, pg_catalog.acldefault('f', p.proowner))
          ) AS acl
         WHERE p.oid = fn.function_oid
           AND acl.grantee = 0
           AND acl.privilege_type = 'EXECUTE'
      ) THEN
        RAISE EXCEPTION 'OPSC_UNCLASSIFIED_DEFINER_PUBLIC_EXECUTE: %', fn_signature;
      END IF;

      FOR role_name IN
        SELECT r.rolname FROM pg_catalog.pg_roles r
         WHERE left(r.rolname, 8) = 'opscore_'
           AND r.rolname <> fn.owner_role
         ORDER BY r.rolname
      LOOP
        IF pg_catalog.has_function_privilege(role_name, fn.function_oid, 'EXECUTE') THEN
          RAISE EXCEPTION 'OPSC_UNCLASSIFIED_DEFINER_EXECUTE_REMAINS: % can execute %',
            role_name, fn_signature;
        END IF;
      END LOOP;

      RAISE EXCEPTION 'OPSC_DEFINER_UNCLASSIFIED_REQUIRES_REVIEW: %; refusing to claim search_path closure', fn_signature;
    END IF;
    classified := classified + 1;

    -- 1. Pin search_path (and row_security where the creating migration declared it).
    EXECUTE format('ALTER FUNCTION %s SET search_path TO %s', fn_signature, entry.expected_search_path);
    IF entry.row_security_off THEN
      EXECUTE format('ALTER FUNCTION %s SET row_security = off', fn_signature);
    END IF;

    -- 2. Never inherit EXECUTE from PUBLIC.
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', fn_signature);

    -- 3. Strip EXECUTE from every opscore_* role that is not on this row's allowlist.
    --    The function owner is never stripped: a SECURITY DEFINER body runs with the
    --    owner's privileges, so the owner is the execution context of nested calls
    --    (075 calls the verifier as opscore_auth_definer). CI proved that stripping the
    --    owner fails closed with "permission denied for function ...".
    --    History check: 023/043/056/057/063/071/075/077 granted these functions to no
    --    other application role, so nothing loses access it previously held.
    FOR role_name IN
      SELECT r.rolname
        FROM pg_catalog.pg_roles r
       WHERE r.rolname LIKE 'opscore\_%'
         AND r.rolname <> fn.owner_role
         AND NOT (r.rolname = ANY (entry.allowed_roles))
       ORDER BY r.rolname
    LOOP
      EXECUTE format('REVOKE ALL ON FUNCTION %s FROM %I', fn_signature, role_name);
    END LOOP;

    -- 4. Grant only the allowlisted roles that exist.
    FOREACH role_name IN ARRAY entry.allowed_roles
    LOOP
      EXECUTE 'SELECT EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = $1)'
         INTO role_exists
        USING role_name;
      IF role_exists THEN
        EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO %I', fn_signature, role_name);
      END IF;
    END LOOP;

    -- 5. Prove the row against the catalog.
    SELECT string_agg(cfg, ',')
      INTO pinned
      FROM pg_catalog.pg_proc p
     CROSS JOIN LATERAL pg_catalog.unnest(COALESCE(p.proconfig, ARRAY[]::text[])) AS cfg
     WHERE p.oid = fn.function_oid
       AND cfg LIKE 'search_path=%';

    IF pinned IS DISTINCT FROM 'search_path=' || entry.expected_search_path THEN
      RAISE EXCEPTION 'OPSC_DEFINER_SEARCH_PATH_PIN_FAILED: % expected [search_path=%] got [%]',
        fn_signature, entry.expected_search_path, COALESCE(pinned, '<none>');
    END IF;

    SELECT p.proacl INTO fn.function_acl FROM pg_catalog.pg_proc p WHERE p.oid = fn.function_oid;
    IF fn.function_acl IS NULL OR EXISTS (
      SELECT 1
        FROM pg_catalog.aclexplode(fn.function_acl) AS acl
       WHERE acl.grantee = 0
         AND acl.privilege_type = 'EXECUTE'
    ) THEN
      RAISE EXCEPTION 'OPSC_DEFINER_ACL_GRANTS_PUBLIC: %', fn_signature;
    END IF;

    SELECT COALESCE(array_agg(DISTINCT r.rolname ORDER BY r.rolname), ARRAY[]::text[])
      INTO exec_holders
      FROM pg_catalog.aclexplode(fn.function_acl) AS acl
      JOIN pg_catalog.pg_roles r ON r.oid = acl.grantee
     WHERE acl.privilege_type = 'EXECUTE';

    FOREACH role_name IN ARRAY entry.allowed_roles
    LOOP
      IF EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = role_name)
         AND NOT pg_catalog.has_function_privilege(role_name, fn.function_oid, 'EXECUTE') THEN
        RAISE EXCEPTION 'OPSC_DEFINER_ALLOWLISTED_GRANT_MISSING: % lacks EXECUTE on %', role_name, fn_signature;
      END IF;
    END LOOP;

    FOREACH role_name IN ARRAY exec_holders
    LOOP
      IF role_name LIKE 'opscore\_%'
         AND role_name <> fn.owner_role
         AND NOT (role_name = ANY (entry.allowed_roles)) THEN
        RAISE EXCEPTION 'OPSC_DEFINER_GRANT_OUTSIDE_ALLOWLIST: % holds EXECUTE on %', role_name, fn_signature;
      END IF;
    END LOOP;
    -- Effective privileges include inherited role membership, not only direct ACL rows.
    FOR role_name IN
      SELECT r.rolname
        FROM pg_catalog.pg_roles r
       WHERE left(r.rolname, 8) = 'opscore_'
         AND r.rolname <> fn.owner_role
         AND NOT (r.rolname = ANY (entry.allowed_roles))
       ORDER BY r.rolname
    LOOP
      IF pg_catalog.has_function_privilege(role_name, fn.function_oid, 'EXECUTE') THEN
        RAISE EXCEPTION 'OPSC_DEFINER_EFFECTIVE_GRANT_OUTSIDE_ALLOWLIST: % can execute %',
          role_name, fn_signature;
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
