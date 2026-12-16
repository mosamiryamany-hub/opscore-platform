-- 095: explicit sector and site binding for Warehouse Intelligence records.
-- Existing warehouse.site_id, supplier.sector_code and purchase_order.sector_code
-- remain NULL; legacy data is quarantined from sector-scoped WMS reads until
-- an administrator maps it explicitly. No sector is inferred from old labels.
BEGIN;
ALTER TABLE public.sc_warehouses ADD COLUMN IF NOT EXISTS site_id text;
ALTER TABLE public.sc_suppliers ADD COLUMN IF NOT EXISTS sector_code text;
ALTER TABLE public.sc_purchase_orders ADD COLUMN IF NOT EXISTS sector_code text;
ALTER TABLE public.sc_items ADD COLUMN IF NOT EXISTS sector_binding_status text NOT NULL DEFAULT 'unassigned' CHECK (sector_binding_status IN ('unassigned','assigned'));
DO $fk$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_constraint
    WHERE conrelid='public.sc_warehouses'::regclass AND conname='fk_sc_warehouses_org_site') THEN
    ALTER TABLE public.sc_warehouses ADD CONSTRAINT fk_sc_warehouses_org_site
      FOREIGN KEY (organization_id,site_id)
      REFERENCES public.sites(organization_id,id) ON DELETE RESTRICT;
  END IF;
END
$fk$;
CREATE INDEX IF NOT EXISTS idx_sc_warehouses_org_sector_site
  ON public.sc_warehouses(organization_id,sector_code,site_id,status);
CREATE INDEX IF NOT EXISTS idx_sc_suppliers_org_sector
  ON public.sc_suppliers(organization_id,sector_code,status);
CREATE INDEX IF NOT EXISTS idx_sc_purchase_orders_org_sector
  ON public.sc_purchase_orders(organization_id,sector_code,status);
COMMIT;
