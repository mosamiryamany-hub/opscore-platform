-- 105: tenant-scoped packages and packed order-line quantities.
BEGIN;
CREATE TABLE IF NOT EXISTS public.sc_customer_order_packages (
 id text PRIMARY KEY,
 organization_id text NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
 order_id text NOT NULL,
 package_number text NOT NULL,
 weight_kg numeric(14,4) NOT NULL DEFAULT 0 CHECK(weight_kg>=0),
 dimensions_json text NOT NULL DEFAULT '{}',
 created_by text NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(organization_id,id),
 UNIQUE(organization_id,order_id,package_number),
 FOREIGN KEY(organization_id,order_id) REFERENCES public.sc_customer_orders(organization_id,id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS public.sc_customer_order_package_lines (
 id text PRIMARY KEY,
 organization_id text NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
 package_id text NOT NULL,
 order_id text NOT NULL,
 order_line_id text NOT NULL,
 item_id text NOT NULL,
 quantity numeric(20,6) NOT NULL CHECK(quantity>0),
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(organization_id,id),
 FOREIGN KEY(organization_id,package_id) REFERENCES public.sc_customer_order_packages(organization_id,id) ON DELETE CASCADE,
 FOREIGN KEY(organization_id,order_id) REFERENCES public.sc_customer_orders(organization_id,id) ON DELETE CASCADE,
 FOREIGN KEY(organization_id,order_line_id) REFERENCES public.sc_customer_order_lines(organization_id,id) ON DELETE RESTRICT,
 FOREIGN KEY(organization_id,item_id) REFERENCES public.sc_items(organization_id,id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS idx_sc_customer_order_packages_order ON public.sc_customer_order_packages(organization_id,order_id,created_at DESC);
CREATE INDEX IF NOT EXISTS idx_fk_sc_customer_order_packages_created_by ON public.sc_customer_order_packages(created_by);
CREATE INDEX IF NOT EXISTS idx_sc_customer_order_package_lines_package ON public.sc_customer_order_package_lines(organization_id,package_id);
CREATE INDEX IF NOT EXISTS idx_fk_sc_customer_order_package_lines_order ON public.sc_customer_order_package_lines(organization_id,order_id);
CREATE INDEX IF NOT EXISTS idx_fk_sc_customer_order_package_lines_line ON public.sc_customer_order_package_lines(organization_id,order_line_id);
CREATE INDEX IF NOT EXISTS idx_fk_sc_customer_order_package_lines_item ON public.sc_customer_order_package_lines(organization_id,item_id);
DO $rls$
DECLARE t text;
BEGIN
 FOREACH t IN ARRAY ARRAY['sc_customer_order_packages','sc_customer_order_package_lines'] LOOP
  EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY',t);
  EXECUTE format('CREATE POLICY opscore_tenant_isolation ON public.%I USING (organization_id::text = public.opscore_current_tenant()) WITH CHECK (organization_id::text = public.opscore_current_tenant())',t);
  EXECUTE format('CREATE POLICY opscore_tenant_boundary_guard ON public.%I AS RESTRICTIVE USING (organization_id::text = public.opscore_current_tenant()) WITH CHECK (organization_id::text = public.opscore_current_tenant())',t);
  EXECUTE format('REVOKE ALL PRIVILEGES ON TABLE public.%I FROM PUBLIC',t);
 END LOOP;
 IF EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname='opscore_runtime') THEN
  GRANT SELECT,INSERT,UPDATE ON public.sc_customer_order_packages TO opscore_runtime;
  GRANT SELECT,INSERT,UPDATE ON public.sc_customer_order_package_lines TO opscore_runtime;
 END IF;
END $rls$;
COMMIT;
