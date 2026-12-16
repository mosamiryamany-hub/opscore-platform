-- 095: bind warehouse records to an explicit tenant-owned site.
-- Existing rows remain NULL (unassigned) and must be explicitly mapped; no
-- sector/site is inferred from legacy sector_code values.
BEGIN;
ALTER TABLE public.sc_warehouses ADD COLUMN IF NOT EXISTS site_id text;
DO $fk$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_constraint
    WHERE conrelid='public.sc_warehouses'::regclass
      AND conname='fk_sc_warehouses_org_site'
  ) THEN
    ALTER TABLE public.sc_warehouses
      ADD CONSTRAINT fk_sc_warehouses_org_site
      FOREIGN KEY (organization_id,site_id)
      REFERENCES public.sites(organization_id,id)
      ON DELETE RESTRICT;
  END IF;
END
$fk$;
CREATE INDEX IF NOT EXISTS idx_sc_warehouses_org_sector_site
  ON public.sc_warehouses(organization_id,sector_code,site_id,status);
COMMIT;
