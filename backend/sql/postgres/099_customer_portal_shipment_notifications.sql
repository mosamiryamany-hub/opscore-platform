-- 099: customer-scoped, durable in-portal shipment notifications.
-- The event consumer writes once per tenant/event; portal reads remain customer-scoped.
BEGIN;
CREATE TABLE IF NOT EXISTS public.sc_customer_portal_notifications (
 id text PRIMARY KEY,
 organization_id text NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
 customer_id text NOT NULL,
 order_id text NOT NULL,
 event_id text NOT NULL,
 event_type text NOT NULL CHECK (event_type IN ('commerce.order.shipped.v1')),
 title text NOT NULL,
 body text NOT NULL,
 correlation_id text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 read_at timestamptz,
 UNIQUE (organization_id,id),
 UNIQUE (organization_id,event_id),
 FOREIGN KEY (organization_id,customer_id) REFERENCES public.customers(organization_id,id) ON DELETE CASCADE,
 FOREIGN KEY (organization_id,order_id) REFERENCES public.sc_customer_orders(organization_id,id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_sc_portal_notifications_customer_created
 ON public.sc_customer_portal_notifications(organization_id,customer_id,created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sc_portal_notifications_order
 ON public.sc_customer_portal_notifications(organization_id,order_id);
DO $rls$
BEGIN
 EXECUTE 'ALTER TABLE public.sc_customer_portal_notifications ENABLE ROW LEVEL SECURITY';
 EXECUTE 'ALTER TABLE public.sc_customer_portal_notifications FORCE ROW LEVEL SECURITY';
 EXECUTE 'CREATE POLICY opscore_tenant_isolation ON public.sc_customer_portal_notifications USING (organization_id::text = public.opscore_current_tenant()) WITH CHECK (organization_id::text = public.opscore_current_tenant())';
 EXECUTE 'CREATE POLICY opscore_tenant_boundary_guard ON public.sc_customer_portal_notifications AS RESTRICTIVE USING (organization_id::text = public.opscore_current_tenant()) WITH CHECK (organization_id::text = public.opscore_current_tenant())';
 EXECUTE 'REVOKE ALL PRIVILEGES ON TABLE public.sc_customer_portal_notifications FROM PUBLIC';
 IF EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname='opscore_runtime') THEN
  EXECUTE 'GRANT SELECT, INSERT, UPDATE ON TABLE public.sc_customer_portal_notifications TO opscore_runtime';
 END IF;
END $rls$;
COMMIT;
