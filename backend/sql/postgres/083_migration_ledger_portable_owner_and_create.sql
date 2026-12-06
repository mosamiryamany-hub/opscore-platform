-- Forward repair: portable schema_migrations bootstrap + apply-role defaults.
-- Does not rewrite historical 046/049/059 checksums already recorded in production ledgers.

DO $ledger$
BEGIN
  IF to_regclass('public.schema_migrations') IS NULL THEN
    CREATE TABLE public.schema_migrations (
      filename text PRIMARY KEY,
      sha256 text NOT NULL,
      applied_at timestamptz NOT NULL DEFAULT clock_timestamp()
    );
  END IF;
END
$ledger$;

ALTER TABLE public.schema_migrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.schema_migrations FORCE ROW LEVEL SECURITY;

-- Ensure the current apply role can manage the ledger even when neondb_owner is absent.
DO $policy$
DECLARE
  apply_role text := session_user;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'schema_migrations'
      AND policyname = 'opscore_schema_migrations_apply_role'
  ) THEN
    EXECUTE format(
      $sql$
        CREATE POLICY opscore_schema_migrations_apply_role
          ON public.schema_migrations
          FOR ALL
          TO %I
          USING (true)
          WITH CHECK (true)
      $sql$,
      apply_role
    );
  END IF;
END
$policy$;

REVOKE ALL PRIVILEGES ON TABLE public.schema_migrations FROM PUBLIC;

-- Default privileges attach to the role that CREATES the objects. The runner
-- authenticates as the dedicated migrator login and then SET ROLEs into the
-- compatibility owner before executing files, so session_user differs from
-- current_user on self-hosted installs. ALTER DEFAULT PRIVILEGES requires
-- privileges of the role named in FOR ROLE, which is the executing owner.
DO $defpriv$
DECLARE
  apply_role text := current_user;
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'opscore_runtime') THEN
    EXECUTE format(
      'ALTER DEFAULT PRIVILEGES FOR ROLE %I IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO opscore_runtime',
      apply_role
    );
    EXECUTE format(
      'ALTER DEFAULT PRIVILEGES FOR ROLE %I IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO opscore_runtime',
      apply_role
    );
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'opscore_app') THEN
    EXECUTE format(
      'ALTER DEFAULT PRIVILEGES FOR ROLE %I IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO opscore_app',
      apply_role
    );
    EXECUTE format(
      'ALTER DEFAULT PRIVILEGES FOR ROLE %I IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO opscore_app',
      apply_role
    );
  END IF;
END
$defpriv$;
