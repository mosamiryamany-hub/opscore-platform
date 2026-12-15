-- Forward migration 093: enforce same-parent references for supply-chain custody data.
-- PostgreSQL 091 already enforces tenant-composite foreign keys. This migration
-- closes the remaining same-tenant parent gaps so PostgreSQL and SQLite expose
-- the same schema-33 contract.
-- Fail closed if pre-schema-33 data already contains inconsistent same-tenant parents.
DO $preflight$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM public.sc_stock_reservations r
    LEFT JOIN public.sc_bins b
      ON b.id = r.bin_id AND b.organization_id = r.organization_id
    WHERE r.bin_id IS NOT NULL
      AND (b.id IS NULL OR b.warehouse_id IS DISTINCT FROM r.warehouse_id)
  ) THEN
    RAISE EXCEPTION 'SC_STOCK_RESERVATION_LEGACY_BIN_PARENT_MISMATCH';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.sc_stock_reservations r
    LEFT JOIN public.sc_item_lots l
      ON l.id = r.lot_id AND l.organization_id = r.organization_id
    WHERE r.lot_id IS NOT NULL
      AND (l.id IS NULL OR l.item_id IS DISTINCT FROM r.item_id)
  ) THEN
    RAISE EXCEPTION 'SC_STOCK_RESERVATION_LEGACY_LOT_PARENT_MISMATCH';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.sc_inventory_ledger e
    LEFT JOIN public.sc_bins b
      ON b.id = e.bin_id AND b.organization_id = e.organization_id
    WHERE e.bin_id IS NOT NULL
      AND (b.id IS NULL OR b.warehouse_id IS DISTINCT FROM e.warehouse_id)
  ) THEN
    RAISE EXCEPTION 'SC_INVENTORY_LEDGER_LEGACY_BIN_PARENT_MISMATCH';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.sc_inventory_ledger e
    LEFT JOIN public.sc_item_lots l
      ON l.id = e.lot_id AND l.organization_id = e.organization_id
    WHERE e.lot_id IS NOT NULL
      AND (l.id IS NULL OR (e.item_id IS NOT NULL AND l.item_id IS DISTINCT FROM e.item_id))
  ) THEN
    RAISE EXCEPTION 'SC_INVENTORY_LEDGER_LEGACY_LOT_PARENT_MISMATCH';
  END IF;
END;
$preflight$;

CREATE OR REPLACE FUNCTION public.opscore_sc_item_lots_parent_integrity()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $fn$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.sc_items i
    WHERE i.id = NEW.item_id
      AND i.organization_id = NEW.organization_id
  ) THEN
    RAISE EXCEPTION 'SC_ITEM_LOT_TENANT_REFERENCE_MISMATCH'
      USING ERRCODE = '23514';
  END IF;

  IF NEW.supplier_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.sc_suppliers s
    WHERE s.id = NEW.supplier_id
      AND s.organization_id = NEW.organization_id
  ) THEN
    RAISE EXCEPTION 'SC_ITEM_LOT_TENANT_REFERENCE_MISMATCH'
      USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$fn$;

CREATE TRIGGER trg_sc_item_lots_parent_integrity
BEFORE INSERT OR UPDATE OF organization_id, item_id, supplier_id
ON public.sc_item_lots
FOR EACH ROW
EXECUTE FUNCTION public.opscore_sc_item_lots_parent_integrity();


CREATE OR REPLACE FUNCTION public.opscore_sc_stock_reservations_parent_integrity()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $fn$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.sc_items i
    WHERE i.id = NEW.item_id
      AND i.organization_id = NEW.organization_id
  ) OR NOT EXISTS (
    SELECT 1 FROM public.sc_warehouses w
    WHERE w.id = NEW.warehouse_id
      AND w.organization_id = NEW.organization_id
  ) THEN
    RAISE EXCEPTION 'SC_STOCK_RESERVATION_TENANT_REFERENCE_MISMATCH'
      USING ERRCODE = '23514';
  END IF;

  IF NEW.bin_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.sc_bins b
    WHERE b.id = NEW.bin_id
      AND b.organization_id = NEW.organization_id
      AND b.warehouse_id = NEW.warehouse_id
  ) THEN
    RAISE EXCEPTION 'SC_STOCK_RESERVATION_TENANT_REFERENCE_MISMATCH'
      USING ERRCODE = '23514';
  END IF;

  IF NEW.lot_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.sc_item_lots l
    WHERE l.id = NEW.lot_id
      AND l.organization_id = NEW.organization_id
      AND l.item_id = NEW.item_id
  ) THEN
    RAISE EXCEPTION 'SC_STOCK_RESERVATION_TENANT_REFERENCE_MISMATCH'
      USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$fn$;

CREATE TRIGGER trg_sc_stock_reservations_parent_integrity
BEFORE INSERT OR UPDATE OF organization_id, item_id, warehouse_id, bin_id, lot_id
ON public.sc_stock_reservations
FOR EACH ROW
EXECUTE FUNCTION public.opscore_sc_stock_reservations_parent_integrity();


CREATE OR REPLACE FUNCTION public.opscore_sc_inventory_ledger_parent_integrity()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $fn$
BEGIN
  IF NEW.item_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.sc_items i
    WHERE i.id = NEW.item_id
      AND i.organization_id = NEW.organization_id
  ) THEN
    RAISE EXCEPTION 'SC_INVENTORY_LEDGER_TENANT_REFERENCE_MISMATCH'
      USING ERRCODE = '23514';
  END IF;

  IF NEW.warehouse_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.sc_warehouses w
    WHERE w.id = NEW.warehouse_id
      AND w.organization_id = NEW.organization_id
  ) THEN
    RAISE EXCEPTION 'SC_INVENTORY_LEDGER_TENANT_REFERENCE_MISMATCH'
      USING ERRCODE = '23514';
  END IF;

  IF NEW.bin_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.sc_bins b
    WHERE b.id = NEW.bin_id
      AND b.organization_id = NEW.organization_id
      AND b.warehouse_id = NEW.warehouse_id
  ) THEN
    RAISE EXCEPTION 'SC_INVENTORY_LEDGER_TENANT_REFERENCE_MISMATCH'
      USING ERRCODE = '23514';
  END IF;

  IF NEW.lot_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.sc_item_lots l
    WHERE l.id = NEW.lot_id
      AND l.organization_id = NEW.organization_id
      AND (NEW.item_id IS NULL OR l.item_id = NEW.item_id)
  ) THEN
    RAISE EXCEPTION 'SC_INVENTORY_LEDGER_TENANT_REFERENCE_MISMATCH'
      USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$fn$;

CREATE TRIGGER trg_sc_inventory_ledger_parent_integrity
BEFORE INSERT ON public.sc_inventory_ledger
FOR EACH ROW
EXECUTE FUNCTION public.opscore_sc_inventory_ledger_parent_integrity();
