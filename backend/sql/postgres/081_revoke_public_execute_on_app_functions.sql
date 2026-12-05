-- 081_revoke_public_execute_on_app_functions.sql
-- Section 2 / item 26.
-- Scope is deliberately limited to functions owned by the migration owner in
-- application schemas. Extension-owned PostGIS/pgcrypto functions are not
-- modified. The migration is idempotent and fails closed if run by an
-- unauthorized role.

DO $migration$
DECLARE
  fn record;
BEGIN
  IF current_user NOT IN ('neondb_owner', 'postgres') THEN
    RAISE EXCEPTION 'MIGRATION_081_UNAUTHORIZED_ROLE:%', current_user;
  END IF;

  -- Prevent future application-owned functions from inheriting PUBLIC EXECUTE.
  -- PostgreSQL per-schema default-privilege REVOKEs cannot undo the
  -- global PUBLIC EXECUTE default. Revoke globally for every role that owns
  -- application functions, so future functions stay private in every schema.
  ALTER DEFAULT PRIVILEGES FOR ROLE neondb_owner
    REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;
  ALTER DEFAULT PRIVILEGES FOR ROLE opscore_auth_definer
    REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;

  -- Remove PUBLIC EXECUTE only from functions owned by the application
  -- migration owner. Extension-owned functions remain untouched.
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
    RAISE EXCEPTION 'MIGRATION_081_PUBLIC_EXECUTE_REMAINS:%', remaining;
  END IF;
END
$assertion$;
