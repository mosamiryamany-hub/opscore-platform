-- 127: Repair the authentication throttle relation for PostgreSQL databases
-- whose historical bootstrap omitted the canonical system table.
-- This is additive and matches backend/db/postgresql_schema.sql.
BEGIN;

CREATE TABLE IF NOT EXISTS public.login_throttle (
  throttle_key TEXT PRIMARY KEY,
  window_start BIGINT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  locked_until BIGINT NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_login_throttle_updated
  ON public.login_throttle(updated_at);

DO $migration$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'opscore_runtime'
  ) THEN
    RAISE EXCEPTION 'OPScore runtime role is required before migration 127';
  END IF;
END
$migration$;

ALTER TABLE public.login_throttle ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.login_throttle FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS opscore_system_table_guard ON public.login_throttle;
CREATE POLICY opscore_system_table_guard
  ON public.login_throttle
  FOR ALL TO opscore_runtime
  USING (true) WITH CHECK (true);

REVOKE ALL PRIVILEGES ON TABLE public.login_throttle FROM PUBLIC;
GRANT SELECT, INSERT, UPDATE, DELETE
  ON TABLE public.login_throttle TO opscore_runtime;

COMMIT;
