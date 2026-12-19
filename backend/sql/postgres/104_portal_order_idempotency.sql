-- 104: make customer portal order submission idempotent.
BEGIN;
ALTER TABLE public.sc_customer_orders ADD COLUMN IF NOT EXISTS portal_idempotency_key text;
ALTER TABLE public.sc_customer_orders ADD COLUMN IF NOT EXISTS portal_request_sha256 text;
CREATE UNIQUE INDEX IF NOT EXISTS uq_sc_customer_orders_portal_idem
 ON public.sc_customer_orders(organization_id,customer_id,portal_idempotency_key)
 WHERE portal_idempotency_key IS NOT NULL;
COMMIT;
