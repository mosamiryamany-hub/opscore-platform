-- 110: idempotent, reservation-bound physical order pick confirmations.
BEGIN;
CREATE TABLE IF NOT EXISTS public.sc_customer_order_pick_batches (
 id text PRIMARY KEY,
 organization_id text NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
 order_id text NOT NULL,
 idempotency_key text NOT NULL,
 request_sha256 text NOT NULL,
 picked_by text NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(organization_id,id),
 UNIQUE(organization_id,idempotency_key),
 FOREIGN KEY(organization_id,order_id) REFERENCES public.sc_customer_orders(organization_id,id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS public.sc_customer_order_picks (
 id text PRIMARY KEY,
 organization_id text NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
 batch_id text NOT NULL,
 order_id text NOT NULL,
 reservation_id text NOT NULL,
 item_id text NOT NULL,
 quantity numeric(20,6) NOT NULL CHECK(quantity>0),
 picked_by text NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(organization_id,id),
 FOREIGN KEY(organization_id,batch_id) REFERENCES public.sc_customer_order_pick_batches(organization_id,id) ON DELETE CASCADE,
 FOREIGN KEY(organization_id,order_id) REFERENCES public.sc_customer_orders(organization_id,id) ON DELETE CASCADE,
 FOREIGN KEY(organization_id,reservation_id) REFERENCES public.sc_stock_reservations(organization_id,id) ON DELETE RESTRICT,
 FOREIGN KEY(organization_id,item_id) REFERENCES public.sc_items(organization_id,id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS idx_sc_customer_order_pick_batches_order ON public.sc_customer_order_pick_batches(organization_id,order_id,created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sc_customer_order_picks_order_item ON public.sc_customer_order_picks(organization_id,order_id,item_id);
CREATE INDEX IF NOT EXISTS idx_sc_customer_order_picks_reservation ON public.sc_customer_order_picks(organization_id,reservation_id);
CREATE INDEX IF NOT EXISTS idx_fk_sc_customer_order_pick_batches_picked_by ON public.sc_customer_order_pick_batches(picked_by);
CREATE INDEX IF NOT EXISTS idx_fk_sc_customer_order_picks_batch ON public.sc_customer_order_picks(organization_id,batch_id);
CREATE INDEX IF NOT EXISTS idx_fk_sc_customer_order_picks_order ON public.sc_customer_order_picks(organization_id,order_id);
CREATE INDEX IF NOT EXISTS idx_fk_sc_customer_order_picks_reservation ON public.sc_customer_order_picks(organization_id,reservation_id);
CREATE INDEX IF NOT EXISTS idx_fk_sc_customer_order_picks_item ON public.sc_customer_order_picks(organization_id,item_id);
CREATE INDEX IF NOT EXISTS idx_fk_sc_customer_order_picks_picked_by ON public.sc_customer_order_picks(picked_by);
DO $rls$
DECLARE t text;
BEGIN
 FOREACH t IN ARRAY ARRAY['sc_customer_order_pick_batches','sc_customer_order_picks'] LOOP
  EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY',t);
  EXECUTE format('CREATE POLICY opscore_tenant_isolation ON public.%I USING (organization_id::text = public.opscore_current_tenant()) WITH CHECK (organization_id::text = public.opscore_current_tenant())',t);
  EXECUTE format('CREATE POLICY opscore_tenant_boundary_guard ON public.%I AS RESTRICTIVE USING (organization_id::text = public.opscore_current_tenant()) WITH CHECK (organization_id::text = public.opscore_current_tenant())',t);
  EXECUTE format('REVOKE ALL PRIVILEGES ON TABLE public.%I FROM PUBLIC',t);
 END LOOP;
 IF EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname='opscore_runtime') THEN
  GRANT SELECT,INSERT,UPDATE ON public.sc_customer_order_pick_batches TO opscore_runtime;
  GRANT SELECT,INSERT,UPDATE ON public.sc_customer_order_picks TO opscore_runtime;
 END IF;
END $rls$;
COMMIT;
