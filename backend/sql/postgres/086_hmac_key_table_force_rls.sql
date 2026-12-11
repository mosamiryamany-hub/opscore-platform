-- 086: make the global signed-context HMAC key catalogue default-deny under RLS.
-- The table has no tenant dimension: it is only readable by the dedicated,
-- non-login opscore_auth_definer role used by SECURITY DEFINER verifiers.
BEGIN;

DO $preflight$
DECLARE
  table_owner text;
  definer_bypass boolean;
  definer_login boolean;
BEGIN
  IF pg_catalog.to_regclass('opscore_security.context_hmac_keys') IS NULL THEN
    RAISE EXCEPTION 'MIGRATION_086_HMAC_KEY_TABLE_MISSING';
  END IF;

  SELECT pg_catalog.pg_get_userbyid(c.relowner)
    INTO table_owner
    FROM pg_catalog.pg_class c
   WHERE c.oid = pg_catalog.to_regclass('opscore_security.context_hmac_keys');

  SELECT r.rolbypassrls, r.rolcanlogin
    INTO definer_bypass, definer_login
    FROM pg_catalog.pg_roles r
   WHERE r.rolname = 'opscore_auth_definer';

  IF table_owner IS DISTINCT FROM 'opscore_auth_definer'
     OR definer_bypass IS DISTINCT FROM true
     OR definer_login IS DISTINCT FROM false THEN
    RAISE EXCEPTION 'MIGRATION_086_HMAC_KEY_DEFINER_CONTRACT_INVALID';
  END IF;
END
$preflight$;

-- Continue as the owner for both DDL and verification: the migration runner's
-- login intentionally has no USAGE on this private schema.
SET LOCAL ROLE opscore_auth_definer;
ALTER TABLE opscore_security.context_hmac_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE opscore_security.context_hmac_keys FORCE ROW LEVEL SECURITY;

DO $verify$
DECLARE
  rls_enabled boolean;
  rls_forced boolean;
  policy_count integer;
  runtime_select boolean;
  public_select boolean;
BEGIN
  SELECT c.relrowsecurity, c.relforcerowsecurity
    INTO rls_enabled, rls_forced
    FROM pg_catalog.pg_class c
   WHERE c.oid = pg_catalog.to_regclass('opscore_security.context_hmac_keys');

  SELECT count(*)::integer INTO policy_count
    FROM pg_catalog.pg_policy p
   WHERE p.polrelid = pg_catalog.to_regclass('opscore_security.context_hmac_keys');

  SELECT pg_catalog.has_table_privilege('opscore_runtime',
           'opscore_security.context_hmac_keys', 'SELECT'),
         pg_catalog.has_table_privilege('public',
           'opscore_security.context_hmac_keys', 'SELECT')
    INTO runtime_select, public_select;

  IF rls_enabled IS DISTINCT FROM true
     OR rls_forced IS DISTINCT FROM true
     OR policy_count <> 0
     OR runtime_select IS DISTINCT FROM false
     OR public_select IS DISTINCT FROM false THEN
    RAISE EXCEPTION 'MIGRATION_086_HMAC_KEY_DEFAULT_DENY_CONTRACT_FAILED';
  END IF;
END
$verify$;

RESET ROLE;
COMMIT;
