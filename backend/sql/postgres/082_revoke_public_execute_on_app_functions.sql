-- 082_revoke_public_execute_on_app_functions.sql
-- Section 2 / item 26.
-- Limit the change to application-owned functions in the application schemas;
-- extension-owned PostGIS/pgcrypto functions are intentionally untouched.
-- The migration is idempotent and fails closed when run by an unauthorized role.

DO $migration$
DECLARE
  fn record;
BEGIN
  IF current_user NOT IN ('neondb_owner', 'postgres') THEN
    RAISE EXCEPTION 'MIGRATION_082_UNAUTHORIZED_ROLE:%', current_user;
  END IF;

  -- PostgreSQL grants EXECUTE to PUBLIC by default. Remove that default for
  -- application-owned routines so newly-created routines do not reopen the gap.
  ALTER DEFAULT PRIVILEGES FOR ROLE neondb_owner
    REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;
  ALTER DEFAULT PRIVILEGES FOR ROLE opscore_auth_definer
    REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;

  -- Revoke PUBLIC EXECUTE only from functions owned by the application owner.
  FOR fn IN
    SELECT p.oid::regprocedure AS signature
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    JOIN pg_roles r ON r.oid = p.proowner
    WHERE n.nspname IN ('public', 'opscore_security')
      AND r.rolname = 'neondb_owner'
  LOOP
    EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC', fn.signature);
  END LOOP;
END
$migration$;

-- Catalog assertion: no application-owned function in the scoped schemas may
-- expose EXECUTE to PUBLIC after this migration.
DO $assertion$
DECLARE
  remaining integer;
BEGIN
  SELECT count(*) INTO remaining
  FROM pg_proc p
  JOIN pg_namespace n ON n.oid = p.pronamespace
  JOIN pg_roles r ON r.oid = p.proowner
  WHERE n.nspname IN ('public', 'opscore_security')
    AND r.rolname = 'neondb_owner'
    AND EXISTS (
      SELECT 1
      FROM aclexplode(COALESCE(p.proacl, acldefault('f', p.proowner))) acl
      WHERE acl.grantee = 0
        AND acl.privilege_type = 'EXECUTE'
    );
  IF remaining <> 0 THEN
    RAISE EXCEPTION 'MIGRATION_082_PUBLIC_EXECUTE_REMAINS:%', remaining;
  END IF;
END
$assertion$;
