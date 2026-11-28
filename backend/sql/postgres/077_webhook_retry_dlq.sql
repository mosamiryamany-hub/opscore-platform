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

COMMIT;
