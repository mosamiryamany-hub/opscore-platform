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
      FOREIGN KEY (organization_id,site_id) REFERENCES public.sites(organization_id,id) ON DELETE RESTRICT;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_constraint
    WHERE conrelid='public.sc_warehouses'::regclass AND conname='fk_sc_warehouses_sector_site_assignment') THEN
    ALTER TABLE public.sc_warehouses ADD CONSTRAINT fk_sc_warehouses_sector_site_assignment
      FOREIGN KEY (organization_id,sector_code,site_id)
      REFERENCES public.organization_sector_site_assignments(organization_id,sector_code,site_id) ON DELETE RESTRICT;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_constraint
    WHERE conrelid='public.sc_suppliers'::regclass AND conname='fk_sc_suppliers_sector_assignment') THEN
    ALTER TABLE public.sc_suppliers ADD CONSTRAINT fk_sc_suppliers_sector_assignment
      FOREIGN KEY (organization_id,sector_code)
      REFERENCES public.organization_sector_assignments(organization_id,sector_code) ON DELETE RESTRICT;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_constraint
    WHERE conrelid='public.sc_purchase_orders'::regclass AND conname='fk_sc_purchase_orders_sector_assignment') THEN
    ALTER TABLE public.sc_purchase_orders ADD CONSTRAINT fk_sc_purchase_orders_sector_assignment
      FOREIGN KEY (organization_id,sector_code)
      REFERENCES public.organization_sector_assignments(organization_id,sector_code) ON DELETE RESTRICT;
  END IF;
END
$fk$;

CREATE OR REPLACE FUNCTION public.opscore_validate_sc_item_sector_binding()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $function$
BEGIN
  IF NEW.sector_binding_status='assigned' AND NOT EXISTS (
    SELECT 1 FROM public.organization_sector_assignments a
    WHERE a.organization_id=NEW.organization_id AND a.sector_code=NEW.sector_code AND a.status='active'
  ) THEN
    RAISE EXCEPTION 'ITEM_SECTOR_NOT_ASSIGNED' USING ERRCODE='23503';
  END IF;
  RETURN NEW;
END
$function$;

DROP TRIGGER IF EXISTS trg_sc_items_sector_binding ON public.sc_items;
CREATE TRIGGER trg_sc_items_sector_binding
BEFORE INSERT OR UPDATE OF organization_id,sector_code,sector_binding_status
ON public.sc_items
FOR EACH ROW EXECUTE FUNCTION public.opscore_validate_sc_item_sector_binding();
CREATE INDEX IF NOT EXISTS idx_sc_warehouses_org_sector_site
  ON public.sc_warehouses(organization_id,sector_code,site_id,status);
CREATE INDEX IF NOT EXISTS idx_sc_suppliers_org_sector
  ON public.sc_suppliers(organization_id,sector_code,status);
CREATE INDEX IF NOT EXISTS idx_sc_purchase_orders_org_sector
  ON public.sc_purchase_orders(organization_id,sector_code,status);
COMMIT;
