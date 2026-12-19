-- 107: customer cancellation requests with owner/admin review.
BEGIN;
CREATE TABLE IF NOT EXISTS public.sc_customer_order_cancellation_requests (
 id text PRIMARY KEY,
 organization_id text NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
 order_id text NOT NULL,
 customer_id text NOT NULL,
 status text NOT NULL CHECK(status IN ('requested','approved','rejected')),
 reason text NOT NULL,
 decision_reason text,
 idempotency_key text NOT NULL,
 request_sha256 text NOT NULL,
 requested_at timestamptz NOT NULL DEFAULT now(),
 reviewed_by text REFERENCES public.users(id) ON DELETE SET NULL,
 reviewed_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(organization_id,id),
 UNIQUE(organization_id,order_id,idempotency_key),
 FOREIGN KEY(organization_id,order_id) REFERENCES public.sc_customer_orders(organization_id,id) ON DELETE CASCADE,
 FOREIGN KEY(organization_id,customer_id) REFERENCES public.customers(organization_id,id) ON DELETE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_sc_customer_order_cancel_open ON public.sc_customer_order_cancellation_requests(organization_id,order_id) WHERE status='requested';
CREATE INDEX IF NOT EXISTS idx_sc_customer_order_cancel_requests_order ON public.sc_customer_order_cancellation_requests(organization_id,order_id,status,requested_at DESC);
CREATE INDEX IF NOT EXISTS idx_fk_sc_customer_order_cancel_requests_customer ON public.sc_customer_order_cancellation_requests(organization_id,customer_id);
CREATE INDEX IF NOT EXISTS idx_fk_sc_customer_order_cancel_requests_reviewed_by ON public.sc_customer_order_cancellation_requests(reviewed_by);
ALTER TABLE public.sc_customer_order_cancellation_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sc_customer_order_cancellation_requests FORCE ROW LEVEL SECURITY;
CREATE POLICY opscore_tenant_isolation ON public.sc_customer_order_cancellation_requests USING (organization_id::text=public.opscore_current_tenant()) WITH CHECK (organization_id::text=public.opscore_current_tenant());
CREATE POLICY opscore_tenant_boundary_guard ON public.sc_customer_order_cancellation_requests AS RESTRICTIVE USING (organization_id::text=public.opscore_current_tenant()) WITH CHECK (organization_id::text=public.opscore_current_tenant());
REVOKE ALL PRIVILEGES ON TABLE public.sc_customer_order_cancellation_requests FROM PUBLIC;
DO $grant$
BEGIN
 IF EXISTS(SELECT 1 FROM pg_catalog.pg_roles WHERE rolname='opscore_runtime') THEN
  GRANT SELECT,INSERT,UPDATE ON public.sc_customer_order_cancellation_requests TO opscore_runtime;
 END IF;
END $grant$;
COMMIT;
