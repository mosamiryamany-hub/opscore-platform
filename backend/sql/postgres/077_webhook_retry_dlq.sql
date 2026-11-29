-- 077: durable PostgreSQL webhook retry scheduling and dead-letter state.
BEGIN;

ALTER TABLE public.webhook_endpoints
  ADD COLUMN IF NOT EXISTS secret_ciphertext text;

ALTER TABLE public.webhook_deliveries
  ADD COLUMN IF NOT EXISTS next_attempt_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS max_attempts integer NOT NULL DEFAULT 8,
  ADD COLUMN IF NOT EXISTS lease_until timestamptz,
  ADD COLUMN IF NOT EXISTS last_attempt_at timestamptz,
  ADD COLUMN IF NOT EXISTS dead_lettered_at timestamptz;

ALTER TABLE public.webhook_deliveries
  DROP CONSTRAINT IF EXISTS webhook_deliveries_status_check;
ALTER TABLE public.webhook_deliveries
  ADD CONSTRAINT webhook_deliveries_status_check
  CHECK (status IN ('queued','accepted','processing','delivered','failed','dead_letter'));
ALTER TABLE public.webhook_deliveries
  DROP CONSTRAINT IF EXISTS webhook_deliveries_max_attempts_check;
ALTER TABLE public.webhook_deliveries
  ADD CONSTRAINT webhook_deliveries_max_attempts_check CHECK (max_attempts BETWEEN 1 AND 20);
ALTER TABLE public.webhook_deliveries
  DROP CONSTRAINT IF EXISTS webhook_deliveries_attempts_check;
ALTER TABLE public.webhook_deliveries
  ADD CONSTRAINT webhook_deliveries_attempts_check CHECK (attempts >= 0);

-- Unknown legacy failures are quarantined; only known transient failures are resumed.
UPDATE public.webhook_deliveries
SET status = CASE
      WHEN attempts >= 8 THEN 'dead_letter'
      WHEN status='failed' AND COALESCE(last_error,'') NOT IN ('TIMEOUT','DNS_ERROR','NETWORK_ERROR','HTTP_408','HTTP_425','HTTP_429')
        AND LEFT(COALESCE(last_error,''),6) <> 'HTTP_5' THEN 'dead_letter'
      ELSE 'queued'
    END,
    next_attempt_at = now(),
    dead_lettered_at = CASE
      WHEN attempts >= 8 OR (status='failed' AND COALESCE(last_error,'') NOT IN ('TIMEOUT','DNS_ERROR','NETWORK_ERROR','HTTP_408','HTTP_425','HTTP_429')
        AND LEFT(COALESCE(last_error,''),6) <> 'HTTP_5') THEN COALESCE(dead_lettered_at, now())
      ELSE NULL
    END,
    updated_at = now()
WHERE status IN ('failed','accepted');

CREATE INDEX IF NOT EXISTS idx_webhook_deliveries_retry_due
  ON public.webhook_deliveries (organization_id, next_attempt_at, created_at)
  WHERE status IN ('queued','failed','accepted');
CREATE INDEX IF NOT EXISTS idx_webhook_deliveries_expired_lease
  ON public.webhook_deliveries (organization_id, lease_until)
  WHERE status = 'processing';
CREATE INDEX IF NOT EXISTS idx_webhook_deliveries_dead_letter
  ON public.webhook_deliveries (organization_id, dead_lettered_at DESC)
  WHERE status = 'dead_letter';


-- Dedicated worker role: narrowly grant only webhook read/update and signed-tenant helpers.
DO $webhook_worker_grants$
DECLARE
  worker_exists boolean;
  worker_bypass boolean;
  worker_super boolean;
BEGIN
  SELECT EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname='opscore_worker')
    INTO worker_exists;
  IF worker_exists THEN
    SELECT rolsuper, rolbypassrls
      INTO worker_super, worker_bypass
    FROM pg_catalog.pg_roles WHERE rolname='opscore_worker';
    IF worker_super IS DISTINCT FROM false OR worker_bypass IS DISTINCT FROM false THEN
      RAISE EXCEPTION 'WEBHOOK_WORKER_ROLE_MUST_NOT_BYPASS_RLS';
    END IF;
    EXECUTE 'GRANT USAGE ON SCHEMA public, opscore_security TO opscore_worker';
    EXECUTE 'GRANT SELECT (id,organization_id,url,active,secret_ciphertext) ON TABLE public.webhook_endpoints TO opscore_worker';
    EXECUTE 'GRANT SELECT (id,organization_id,endpoint_id,event_type,payload_json,status,attempts,max_attempts,next_attempt_at,created_at,lease_until,last_error,updated_at,dead_lettered_at) ON TABLE public.webhook_deliveries TO opscore_worker';
    EXECUTE 'GRANT UPDATE (status,attempts,max_attempts,last_attempt_at,lease_until,updated_at,dead_lettered_at,last_error,response_code,next_attempt_at) ON TABLE public.webhook_deliveries TO opscore_worker';
    EXECUTE 'GRANT EXECUTE ON FUNCTION opscore_security.verified_rls_context() TO opscore_worker';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.opscore_current_tenant() TO opscore_worker';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.opscore_access_mode() TO opscore_worker';
    EXECUTE 'ALTER TABLE public.webhook_endpoints ENABLE ROW LEVEL SECURITY';
    EXECUTE 'ALTER TABLE public.webhook_endpoints FORCE ROW LEVEL SECURITY';
    EXECUTE 'ALTER TABLE public.webhook_deliveries ENABLE ROW LEVEL SECURITY';
    EXECUTE 'ALTER TABLE public.webhook_deliveries FORCE ROW LEVEL SECURITY';
    EXECUTE 'DROP POLICY IF EXISTS webhook_worker_tenant_access ON public.webhook_endpoints';
    EXECUTE 'CREATE POLICY webhook_worker_tenant_access ON public.webhook_endpoints AS PERMISSIVE FOR SELECT TO opscore_worker USING (organization_id = public.opscore_current_tenant())';
    EXECUTE 'DROP POLICY IF EXISTS webhook_worker_tenant_access ON public.webhook_deliveries';
    EXECUTE 'CREATE POLICY webhook_worker_tenant_access ON public.webhook_deliveries AS PERMISSIVE FOR ALL TO opscore_worker USING (organization_id = public.opscore_current_tenant()) WITH CHECK (organization_id = public.opscore_current_tenant())';
    IF NOT has_column_privilege('opscore_worker','public.webhook_endpoints','secret_ciphertext','SELECT')
       OR NOT has_column_privilege('opscore_worker','public.webhook_endpoints','url','SELECT')
       OR NOT has_column_privilege('opscore_worker','public.webhook_deliveries','payload_json','SELECT')
       OR NOT has_column_privilege('opscore_worker','public.webhook_deliveries','attempts','UPDATE')
       OR NOT has_column_privilege('opscore_worker','public.webhook_deliveries','status','UPDATE')
       OR has_column_privilege('opscore_worker','public.webhook_endpoints','secret_hash','SELECT')
       OR has_table_privilege('opscore_worker','public.webhook_endpoints','SELECT')
       OR has_table_privilege('opscore_worker','public.webhook_deliveries','SELECT')
       OR has_table_privilege('opscore_worker','public.webhook_deliveries','UPDATE')
       OR has_table_privilege('opscore_worker','public.webhook_deliveries','DELETE')
       OR has_table_privilege('opscore_worker','public.webhook_deliveries','INSERT')
       OR NOT has_function_privilege('opscore_worker','opscore_security.verified_rls_context()','EXECUTE')
       OR NOT has_function_privilege('opscore_worker','public.opscore_current_tenant()','EXECUTE')
       OR NOT has_function_privilege('opscore_worker','public.opscore_access_mode()','EXECUTE') THEN
      RAISE EXCEPTION 'WEBHOOK_WORKER_PRIVILEGE_CONTRACT_FAILED';
    END IF;
  END IF;
END
$webhook_worker_grants$;

COMMIT;
