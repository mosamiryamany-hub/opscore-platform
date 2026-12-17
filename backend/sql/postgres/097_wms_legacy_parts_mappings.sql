-- 097: explicit, auditable mappings from legacy work-order parts to WMS.
-- No legacy stock rows are backfilled, reconciled, changed or deleted here.
BEGIN;

CREATE UNIQUE INDEX IF NOT EXISTS uq_parts_org_id
  ON public.parts(organization_id,id);
CREATE UNIQUE INDEX IF NOT EXISTS uq_inventory_locations_org_id
  ON public.inventory_locations(organization_id,id);
CREATE UNIQUE INDEX IF NOT EXISTS uq_work_order_parts_org_id
  ON public.work_order_parts(organization_id,id);

CREATE TABLE IF NOT EXISTS public.legacy_part_wms_item_mappings (
  id text PRIMARY KEY,
  organization_id text NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  legacy_part_id text NOT NULL,
  sector_code text NOT NULL,
  wms_item_id text NOT NULL,
  status text NOT NULL DEFAULT 'active' CHECK(status IN ('active','revoked')),
  mapping_reason text NOT NULL CHECK(length(btrim(mapping_reason))>=3),
  created_by text NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  revoked_by text REFERENCES public.users(id) ON DELETE RESTRICT,
  revoked_at timestamptz,
  UNIQUE(organization_id,id),
  FOREIGN KEY(organization_id,legacy_part_id)
    REFERENCES public.parts(organization_id,id) ON DELETE RESTRICT,
  FOREIGN KEY(organization_id,sector_code)
    REFERENCES public.organization_sector_assignments(organization_id,sector_code) ON DELETE RESTRICT,
  FOREIGN KEY(organization_id,wms_item_id)
    REFERENCES public.sc_items(organization_id,id) ON DELETE RESTRICT,
  CHECK((status='active' AND revoked_by IS NULL AND revoked_at IS NULL)
    OR (status='revoked' AND revoked_by IS NOT NULL AND revoked_at IS NOT NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_legacy_part_wms_item_active
  ON public.legacy_part_wms_item_mappings(organization_id,legacy_part_id,sector_code)
  WHERE status='active';
CREATE INDEX IF NOT EXISTS idx_legacy_part_wms_item_lookup
  ON public.legacy_part_wms_item_mappings(organization_id,legacy_part_id,sector_code,status);
CREATE INDEX IF NOT EXISTS idx_legacy_part_wms_item_target
  ON public.legacy_part_wms_item_mappings(organization_id,wms_item_id);
CREATE INDEX IF NOT EXISTS idx_legacy_part_wms_item_sector
  ON public.legacy_part_wms_item_mappings(organization_id,sector_code);
CREATE INDEX IF NOT EXISTS idx_legacy_part_wms_item_created_by
  ON public.legacy_part_wms_item_mappings(created_by);
CREATE INDEX IF NOT EXISTS idx_legacy_part_wms_item_revoked_by
  ON public.legacy_part_wms_item_mappings(revoked_by);

CREATE TABLE IF NOT EXISTS public.legacy_location_wms_warehouse_mappings (
  id text PRIMARY KEY,
  organization_id text NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  legacy_location_id text NOT NULL,
  sector_code text NOT NULL,
  site_id text NOT NULL,
  warehouse_id text NOT NULL,
  bin_id text,
  status text NOT NULL DEFAULT 'active' CHECK(status IN ('active','revoked')),
  mapping_reason text NOT NULL CHECK(length(btrim(mapping_reason))>=3),
  created_by text NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  revoked_by text REFERENCES public.users(id) ON DELETE RESTRICT,
  revoked_at timestamptz,
  UNIQUE(organization_id,id),
  FOREIGN KEY(organization_id,legacy_location_id)
    REFERENCES public.inventory_locations(organization_id,id) ON DELETE RESTRICT,
  FOREIGN KEY(organization_id,sector_code,site_id)
    REFERENCES public.organization_sector_site_assignments(organization_id,sector_code,site_id) ON DELETE RESTRICT,
  FOREIGN KEY(organization_id,warehouse_id)
    REFERENCES public.sc_warehouses(organization_id,id) ON DELETE RESTRICT,
  FOREIGN KEY(organization_id,bin_id)
    REFERENCES public.sc_bins(organization_id,id) ON DELETE RESTRICT,
  CHECK((status='active' AND revoked_by IS NULL AND revoked_at IS NULL)
    OR (status='revoked' AND revoked_by IS NOT NULL AND revoked_at IS NOT NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_legacy_location_wms_warehouse_active
  ON public.legacy_location_wms_warehouse_mappings(organization_id,legacy_location_id)
  WHERE status='active';
CREATE INDEX IF NOT EXISTS idx_legacy_location_wms_warehouse_lookup
  ON public.legacy_location_wms_warehouse_mappings(organization_id,legacy_location_id,status);
CREATE INDEX IF NOT EXISTS idx_legacy_location_wms_warehouse_site
  ON public.legacy_location_wms_warehouse_mappings(organization_id,sector_code,site_id);
CREATE INDEX IF NOT EXISTS idx_legacy_location_wms_warehouse_target
  ON public.legacy_location_wms_warehouse_mappings(organization_id,warehouse_id,bin_id);
CREATE INDEX IF NOT EXISTS idx_legacy_location_wms_warehouse_bin
  ON public.legacy_location_wms_warehouse_mappings(organization_id,bin_id);
CREATE INDEX IF NOT EXISTS idx_legacy_location_wms_warehouse_created_by
  ON public.legacy_location_wms_warehouse_mappings(created_by);
CREATE INDEX IF NOT EXISTS idx_legacy_location_wms_warehouse_revoked_by
  ON public.legacy_location_wms_warehouse_mappings(revoked_by);

CREATE TABLE IF NOT EXISTS public.work_order_part_wms_reservation_refs (
  id text PRIMARY KEY,
  organization_id text NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  work_order_part_id text NOT NULL,
  wms_reservation_id text NOT NULL,
  idempotency_key text NOT NULL,
  status text NOT NULL DEFAULT 'active' CHECK(status IN ('active','released','consumed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(organization_id,id),
  UNIQUE(organization_id,idempotency_key),
  UNIQUE(organization_id,wms_reservation_id),
  FOREIGN KEY(organization_id,work_order_part_id)
    REFERENCES public.work_order_parts(organization_id,id) ON DELETE RESTRICT,
  FOREIGN KEY(organization_id,wms_reservation_id)
    REFERENCES public.sc_stock_reservations(organization_id,id) ON DELETE RESTRICT
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_work_order_part_wms_reservation_active
  ON public.work_order_part_wms_reservation_refs(organization_id,work_order_part_id)
  WHERE status='active';
CREATE INDEX IF NOT EXISTS idx_work_order_part_wms_reservation_lookup
  ON public.work_order_part_wms_reservation_refs(organization_id,work_order_part_id,status);

CREATE TABLE IF NOT EXISTS public.legacy_inventory_quarantine (
  id text PRIMARY KEY,
  organization_id text NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  entity_type text NOT NULL CHECK(entity_type IN ('part','location','stock','ledger','work_order_part')),
  legacy_record_id text NOT NULL,
  reason_code text NOT NULL,
  detail_sha256 text CHECK(detail_sha256 IS NULL OR detail_sha256 ~ '^[a-f0-9]{64}$'),
  status text NOT NULL DEFAULT 'open' CHECK(status IN ('open','reviewed','resolved')),
  created_at timestamptz NOT NULL DEFAULT now(),
  reviewed_by text REFERENCES public.users(id) ON DELETE RESTRICT,
  reviewed_at timestamptz,
  resolution_note text,
  UNIQUE(organization_id,id),
  UNIQUE(organization_id,entity_type,legacy_record_id,reason_code),
  CHECK((status='open' AND reviewed_by IS NULL AND reviewed_at IS NULL)
    OR (status IN ('reviewed','resolved') AND reviewed_by IS NOT NULL AND reviewed_at IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS idx_legacy_inventory_quarantine_queue
  ON public.legacy_inventory_quarantine(organization_id,status,entity_type,created_at);
CREATE INDEX IF NOT EXISTS idx_legacy_inventory_quarantine_reviewed_by
  ON public.legacy_inventory_quarantine(reviewed_by);

CREATE OR REPLACE FUNCTION public.opscore_validate_legacy_part_wms_item_mapping()
RETURNS trigger
LANGUAGE plpgsql
SET search_path=pg_catalog,public
AS $fn$
BEGIN
  IF NEW.status='active' AND NOT EXISTS (
    SELECT 1 FROM public.parts p
    JOIN public.sc_items i
      ON i.organization_id=NEW.organization_id AND i.id=NEW.wms_item_id
    JOIN public.organization_sector_assignments a
      ON a.organization_id=NEW.organization_id AND a.sector_code=NEW.sector_code AND a.status='active'
    WHERE p.organization_id=NEW.organization_id AND p.id=NEW.legacy_part_id
      AND i.item_type='spare_part' AND i.sector_code=NEW.sector_code
      AND i.sector_binding_status='assigned'
      AND upper(btrim(p.sku))=upper(btrim(i.sku))
      AND lower(btrim(COALESCE(p.unit,'unit')))=lower(btrim(COALESCE(i.unit_code,'unit')))
  ) THEN
    RAISE EXCEPTION 'LEGACY_PART_WMS_ITEM_MAPPING_INVALID' USING ERRCODE='23514';
  END IF;
  RETURN NEW;
END;
$fn$;
DROP TRIGGER IF EXISTS trg_legacy_part_wms_item_validate ON public.legacy_part_wms_item_mappings;
CREATE TRIGGER trg_legacy_part_wms_item_validate
BEFORE INSERT OR UPDATE OF organization_id,legacy_part_id,sector_code,wms_item_id,status
ON public.legacy_part_wms_item_mappings
FOR EACH ROW EXECUTE FUNCTION public.opscore_validate_legacy_part_wms_item_mapping();

CREATE OR REPLACE FUNCTION public.opscore_validate_legacy_location_wms_mapping()
RETURNS trigger
LANGUAGE plpgsql
SET search_path=pg_catalog,public
AS $fn$
BEGIN
  IF NEW.status='active' AND NOT EXISTS (
    SELECT 1 FROM public.sc_warehouses w
    JOIN public.organization_sector_site_assignments a
      ON a.organization_id=NEW.organization_id AND a.sector_code=NEW.sector_code
      AND a.site_id=NEW.site_id AND a.status='active'
    WHERE w.organization_id=NEW.organization_id AND w.id=NEW.warehouse_id
      AND w.sector_code=NEW.sector_code AND w.site_id=NEW.site_id
      AND (NEW.bin_id IS NULL OR EXISTS (
        SELECT 1 FROM public.sc_bins b WHERE b.organization_id=NEW.organization_id
          AND b.id=NEW.bin_id AND b.warehouse_id=NEW.warehouse_id
      ))
  ) THEN
    RAISE EXCEPTION 'LEGACY_LOCATION_WMS_WAREHOUSE_MAPPING_INVALID' USING ERRCODE='23514';
  END IF;
  RETURN NEW;
END;
$fn$;
DROP TRIGGER IF EXISTS trg_legacy_location_wms_mapping_validate ON public.legacy_location_wms_warehouse_mappings;
CREATE TRIGGER trg_legacy_location_wms_mapping_validate
BEFORE INSERT OR UPDATE OF organization_id,legacy_location_id,sector_code,site_id,warehouse_id,bin_id,status
ON public.legacy_location_wms_warehouse_mappings
FOR EACH ROW EXECUTE FUNCTION public.opscore_validate_legacy_location_wms_mapping();

CREATE OR REPLACE FUNCTION public.opscore_validate_work_order_part_wms_reservation_ref()
RETURNS trigger
LANGUAGE plpgsql
SET search_path=pg_catalog,public
AS $fn$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.work_order_parts wp
    JOIN public.legacy_part_wms_item_mappings pm
      ON pm.organization_id=wp.organization_id AND pm.legacy_part_id=wp.part_id AND pm.status='active'
    JOIN public.legacy_location_wms_warehouse_mappings lm
      ON lm.organization_id=wp.organization_id AND lm.legacy_location_id=wp.location_id AND lm.status='active'
    JOIN public.sc_stock_reservations r
      ON r.organization_id=NEW.organization_id AND r.id=NEW.wms_reservation_id
    WHERE wp.organization_id=NEW.organization_id AND wp.id=NEW.work_order_part_id
      AND wp.status IN ('reserved','consumed','returned')
      AND r.item_id=pm.wms_item_id AND r.warehouse_id=lm.warehouse_id
      AND COALESCE(r.bin_id,'')=COALESCE(lm.bin_id,'')
      AND r.reference_type='work_order_part' AND r.reference_id=wp.id
      AND r.status=NEW.status AND r.quantity=wp.quantity
  ) THEN
    RAISE EXCEPTION 'WORK_ORDER_PART_WMS_RESERVATION_REFERENCE_INVALID' USING ERRCODE='23514';
  END IF;
  RETURN NEW;
END;
$fn$;
DROP TRIGGER IF EXISTS trg_work_order_part_wms_reservation_validate ON public.work_order_part_wms_reservation_refs;
CREATE TRIGGER trg_work_order_part_wms_reservation_validate
BEFORE INSERT OR UPDATE OF organization_id,work_order_part_id,wms_reservation_id,idempotency_key,status
ON public.work_order_part_wms_reservation_refs
FOR EACH ROW EXECUTE FUNCTION public.opscore_validate_work_order_part_wms_reservation_ref();

CREATE OR REPLACE FUNCTION public.opscore_prevent_legacy_inventory_history_delete()
RETURNS trigger
LANGUAGE plpgsql
SET search_path=pg_catalog,public
AS $fn$
BEGIN
  RAISE EXCEPTION 'LEGACY_INVENTORY_HISTORY_DELETE_FORBIDDEN' USING ERRCODE='55000';
END;
$fn$;
DO $triggers$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'legacy_part_wms_item_mappings',
    'legacy_location_wms_warehouse_mappings',
    'work_order_part_wms_reservation_refs',
    'legacy_inventory_quarantine'
  ] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_%I_no_delete ON public.%I',t,t);
    EXECUTE format('CREATE TRIGGER trg_%I_no_delete BEFORE DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.opscore_prevent_legacy_inventory_history_delete()',t,t);
  END LOOP;
END;
$triggers$;

DO $rls$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'legacy_part_wms_item_mappings',
    'legacy_location_wms_warehouse_mappings',
    'work_order_part_wms_reservation_refs',
    'legacy_inventory_quarantine'
  ] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',t);
    EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY',t);
    EXECUTE format('CREATE POLICY opscore_tenant_isolation ON public.%I USING (organization_id::text=public.opscore_current_tenant()) WITH CHECK (organization_id::text=public.opscore_current_tenant())',t);
    EXECUTE format('CREATE POLICY opscore_tenant_boundary_guard ON public.%I AS RESTRICTIVE USING (organization_id::text=public.opscore_current_tenant()) WITH CHECK (organization_id::text=public.opscore_current_tenant())',t);
    EXECUTE format('REVOKE ALL PRIVILEGES ON TABLE public.%I FROM PUBLIC',t);
  END LOOP;
END
$rls$;

DO $grants$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname='opscore_runtime') THEN
    GRANT SELECT,INSERT,UPDATE ON TABLE
      public.legacy_part_wms_item_mappings,
      public.legacy_location_wms_warehouse_mappings,
      public.work_order_part_wms_reservation_refs,
      public.legacy_inventory_quarantine TO opscore_runtime;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname='opscore_app') THEN
    GRANT SELECT,INSERT,UPDATE ON TABLE
      public.legacy_part_wms_item_mappings,
      public.legacy_location_wms_warehouse_mappings,
      public.work_order_part_wms_reservation_refs,
      public.legacy_inventory_quarantine TO opscore_app;
  END IF;
END
$grants$;

REVOKE ALL ON FUNCTION public.opscore_validate_legacy_part_wms_item_mapping() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.opscore_validate_legacy_location_wms_mapping() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.opscore_validate_work_order_part_wms_reservation_ref() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.opscore_prevent_legacy_inventory_history_delete() FROM PUBLIC;

COMMIT;
