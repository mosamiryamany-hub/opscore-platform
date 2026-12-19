-- 105: tenant-scoped WMS cycle counts with maker/checker approval.
BEGIN;
CREATE TABLE IF NOT EXISTS public.sc_cycle_counts (
 id text PRIMARY KEY,
 organization_id text NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
 count_number text NOT NULL,
 warehouse_id text NOT NULL,
 item_id text NOT NULL,
 status text NOT NULL CHECK(status IN ('draft','submitted','approved','cancelled')),
 note text NOT NULL DEFAULT '',
 created_by text NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
 approved_by text REFERENCES public.users(id) ON DELETE RESTRICT,
 submitted_at timestamptz,
 approved_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(organization_id,id),
 UNIQUE(organization_id,count_number),
 FOREIGN KEY(organization_id,warehouse_id) REFERENCES public.sc_warehouses(organization_id,id) ON DELETE RESTRICT,
 FOREIGN KEY(organization_id,item_id) REFERENCES public.sc_items(organization_id,id) ON DELETE RESTRICT
);
CREATE TABLE IF NOT EXISTS public.sc_cycle_count_lines (
 id text PRIMARY KEY,
 organization_id text NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
 count_id text NOT NULL,
 item_id text NOT NULL,
 bin_id text,
 expected_quantity numeric(20,6) NOT NULL CHECK(expected_quantity>=0),
 counted_quantity numeric(20,6) CHECK(counted_quantity IS NULL OR counted_quantity>=0),
 variance numeric(20,6),
 note text NOT NULL DEFAULT '',
 counted_by text REFERENCES public.users(id) ON DELETE RESTRICT,
 counted_at timestamptz,
 UNIQUE(organization_id,id),
 FOREIGN KEY(organization_id,count_id) REFERENCES public.sc_cycle_counts(organization_id,id) ON DELETE CASCADE,
 FOREIGN KEY(organization_id,item_id) REFERENCES public.sc_items(organization_id,id) ON DELETE RESTRICT,
 FOREIGN KEY(organization_id,bin_id) REFERENCES public.sc_bins(organization_id,id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS idx_sc_cycle_counts_warehouse_status ON public.sc_cycle_counts(organization_id,warehouse_id,status,created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sc_cycle_count_lines_count ON public.sc_cycle_count_lines(organization_id,count_id);
CREATE INDEX IF NOT EXISTS idx_fk_sc_cycle_counts_item_id ON public.sc_cycle_counts(organization_id,item_id);
CREATE INDEX IF NOT EXISTS idx_fk_sc_cycle_count_lines_item_id ON public.sc_cycle_count_lines(organization_id,item_id);
CREATE INDEX IF NOT EXISTS idx_fk_sc_cycle_count_lines_bin_id ON public.sc_cycle_count_lines(organization_id,bin_id);
CREATE INDEX IF NOT EXISTS idx_fk_sc_cycle_counts_created_by ON public.sc_cycle_counts(created_by);
CREATE INDEX IF NOT EXISTS idx_fk_sc_cycle_counts_approved_by ON public.sc_cycle_counts(approved_by);
CREATE INDEX IF NOT EXISTS idx_fk_sc_cycle_count_lines_counted_by ON public.sc_cycle_count_lines(counted_by);
DO $rls$
DECLARE t text;
BEGIN
 FOREACH t IN ARRAY ARRAY['sc_cycle_counts','sc_cycle_count_lines'] LOOP
  EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY',t);
  EXECUTE format('CREATE POLICY opscore_tenant_isolation ON public.%I USING (organization_id::text = public.opscore_current_tenant()) WITH CHECK (organization_id::text = public.opscore_current_tenant())',t);
  EXECUTE format('CREATE POLICY opscore_tenant_boundary_guard ON public.%I AS RESTRICTIVE USING (organization_id::text = public.opscore_current_tenant()) WITH CHECK (organization_id::text = public.opscore_current_tenant())',t);
  EXECUTE format('REVOKE ALL PRIVILEGES ON TABLE public.%I FROM PUBLIC',t);
 END LOOP;
 IF EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname='opscore_runtime') THEN
  GRANT SELECT,INSERT,UPDATE ON public.sc_cycle_counts TO opscore_runtime;
  GRANT SELECT,INSERT,UPDATE ON public.sc_cycle_count_lines TO opscore_runtime;
 END IF;
END $rls$;
COMMIT;
