-- 078: Close residual SECURITY DEFINER grant/search_path gaps.
-- Idempotent: re-pin search_path, REVOKE PUBLIC execute, grant only runtime roles.
-- Does not invent new DEFINER surfaces; only hardens existing ones.

DO $migration$
DECLARE
  r record;
  expected_sp text;
BEGIN
  FOR r IN
    SELECT n.nspname AS schema_name,
           p.proname AS function_name,
           pg_catalog.pg_get_function_identity_arguments(p.oid) AS args,
           p.oid,
           p.prosecdef AS is_definer,
           (SELECT array_to_string(ARRAY(
              SELECT cfg FROM unnest(coalesce(p.proconfig, ARRAY[]::text[])) AS cfg
              WHERE cfg LIKE 'search_path=%'
           ), ',')) AS search_path_cfg
      FROM pg_catalog.pg_proc p
      JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
     WHERE p.prosecdef = true
       AND n.nspname IN ('public', 'opscore_security')
  LOOP
    -- Trusted search_path only. opscore_security verifier must not prefer public.
    IF r.schema_name = 'opscore_security' THEN
      expected_sp := 'search_path=pg_catalog, opscore_security, pg_temp';
    ELSE
      expected_sp := 'search_path=pg_catalog, public, opscore_security, pg_temp';
      -- Functions that never reference opscore_security may omit it; still require
      -- catalog-first + pg_temp last.
      IF r.search_path_cfg IS NULL
         OR position('pg_catalog' in r.search_path_cfg) = 0
         OR r.search_path_cfg NOT LIKE '%pg_temp%' THEN
        EXECUTE format(
          'ALTER FUNCTION %I.%I(%s) SET search_path TO pg_catalog, public, opscore_security, pg_temp',
          r.schema_name, r.function_name, r.args
        );
      END IF;
    END IF;

    IF r.schema_name = 'opscore_security' THEN
      IF r.search_path_cfg IS DISTINCT FROM expected_sp THEN
        EXECUTE format(
          'ALTER FUNCTION %I.%I(%s) SET search_path TO pg_catalog, opscore_security, pg_temp',
          r.schema_name, r.function_name, r.args
        );
      END IF;
    END IF;

    EXECUTE format(
      'REVOKE ALL ON FUNCTION %I.%I(%s) FROM PUBLIC',
      r.schema_name, r.function_name, r.args
    );

    IF EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'opscore_runtime') THEN
      EXECUTE format(
        'GRANT EXECUTE ON FUNCTION %I.%I(%s) TO opscore_runtime',
        r.schema_name, r.function_name, r.args
      );
    END IF;
    IF EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'opscore_app') THEN
      EXECUTE format(
        'GRANT EXECUTE ON FUNCTION %I.%I(%s) TO opscore_app',
        r.schema_name, r.function_name, r.args
      );
    END IF;
  END LOOP;
END
$migration$;
