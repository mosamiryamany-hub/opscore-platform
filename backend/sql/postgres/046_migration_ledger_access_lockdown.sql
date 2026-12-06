-- Restrict migration history to the migration operator (current applying role).
-- Self-sufficient: creates the ledger if an operator applied SQL without the Node runner.

DO $migration$
BEGIN
  IF to_regclass('public.schema_migrations') IS NULL THEN
    CREATE TABLE public.schema_migrations (
      filename text PRIMARY KEY,
      sha256 text NOT NULL,
      applied_at timestamptz NOT NULL DEFAULT clock_timestamp()
    );
  END IF;
END
$migration$;

ALTER TABLE public.schema_migrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.schema_migrations FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS opscore_schema_migrations_owner_only ON public.schema_migrations;

-- Bind policy to the role currently applying migrations (Neon owner, local migrator, etc.)
-- rather than a hard-coded neondb_owner role that does not exist outside Neon defaults.
DO $policy$
DECLARE
  apply_role text := session_user;
BEGIN
  EXECUTE format(
    $sql$
      CREATE POLICY opscore_schema_migrations_owner_only
        ON public.schema_migrations
        FOR ALL
        TO %I
        USING (true)
        WITH CHECK (true)
    $sql$,
    apply_role
  );
END
$policy$;

REVOKE ALL PRIVILEGES ON TABLE public.schema_migrations FROM PUBLIC;
DO $legacy_app_acl$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname='opscore_app') THEN
    EXECUTE 'REVOKE ALL PRIVILEGES ON TABLE public.schema_migrations FROM opscore_app';
  END IF;
END
$legacy_app_acl$;
