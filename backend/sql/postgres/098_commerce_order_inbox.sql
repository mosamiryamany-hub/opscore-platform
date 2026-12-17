-- 098: durable, idempotent inbox for the commerce.order.submitted.v1 consumer
-- (dedupe key, retry bookkeeping, dead-letter state and replay counter).
-- Additive only: no existing table or row is modified.
BEGIN;

CREATE TABLE IF NOT EXISTS public.integration_inbox (
 id text PRIMARY KEY,
 organization_id text NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
 consumer text NOT NULL,
 event_id text NOT NULL,
 event_type text NOT NULL,
 aggregate_type text NOT NULL,
 aggregate_id text NOT NULL,
 dedupe_key text NOT NULL,
 payload_sha256 text NOT NULL,
 payload_json text NOT NULL,
 status text NOT NULL CHECK (status IN ('processed','failed','dead_letter')),
 attempts integer NOT NULL DEFAULT 1 CHECK (attempts >= 0),
 last_error text,
 replay_count integer NOT NULL DEFAULT 0 CHECK (replay_count >= 0),
 first_received_at timestamptz NOT NULL DEFAULT now(),
 last_attempt_at timestamptz NOT NULL DEFAULT now(),
 processed_at timestamptz,
 UNIQUE (organization_id, consumer, dedupe_key),
 UNIQUE (organization_id, id)
);
CREATE INDEX IF NOT EXISTS idx_integration_inbox_org_status
  ON public.integration_inbox(organization_id, status, last_attempt_at);
CREATE INDEX IF NOT EXISTS idx_integration_inbox_org_aggregate
  ON public.integration_inbox(organization_id, aggregate_type, aggregate_id);

DO $rls$
BEGIN
 EXECUTE 'ALTER TABLE public.integration_inbox ENABLE ROW LEVEL SECURITY';
 EXECUTE 'ALTER TABLE public.integration_inbox FORCE ROW LEVEL SECURITY';
 EXECUTE 'CREATE POLICY opscore_tenant_isolation ON public.integration_inbox USING (organization_id::text = public.opscore_current_tenant()) WITH CHECK (organization_id::text = public.opscore_current_tenant())';
 EXECUTE 'CREATE POLICY opscore_tenant_boundary_guard ON public.integration_inbox AS RESTRICTIVE USING (organization_id::text = public.opscore_current_tenant()) WITH CHECK (organization_id::text = public.opscore_current_tenant())';
 EXECUTE 'REVOKE ALL PRIVILEGES ON TABLE public.integration_inbox FROM PUBLIC';
 IF EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname='opscore_runtime') THEN
  EXECUTE 'GRANT SELECT, INSERT, UPDATE ON TABLE public.integration_inbox TO opscore_runtime';
 END IF;
END $rls$;

COMMIT;
