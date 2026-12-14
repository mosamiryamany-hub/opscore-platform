-- Forward-only tenant-reference guards for SQLite schema version 33.
-- Historical migration 091 is not re-run for databases already at version 32.
-- These triggers provide tenant-composite reference checks without rebuilding
-- tables or changing existing rows. PostgreSQL continues to use composite FKs/RLS.

CREATE TRIGGER IF NOT EXISTS trg_sc_item_lots_tenant_refs_insert
BEFORE INSERT ON sc_item_lots
WHEN
  NOT EXISTS (
    SELECT 1 FROM sc_items i
    WHERE i.id = NEW.item_id AND i.organization_id = NEW.organization_id
  )
  OR (
    NEW.supplier_id IS NOT NULL
    AND NOT EXISTS (
      SELECT 1 FROM sc_suppliers s
      WHERE s.id = NEW.supplier_id AND s.organization_id = NEW.organization_id
    )
  )
BEGIN
  SELECT RAISE(ABORT, 'SC_ITEM_LOT_TENANT_REFERENCE_MISMATCH');
END;

CREATE TRIGGER IF NOT EXISTS trg_sc_item_lots_tenant_refs_update
BEFORE UPDATE OF organization_id, item_id, supplier_id ON sc_item_lots
WHEN
  NOT EXISTS (
    SELECT 1 FROM sc_items i
    WHERE i.id = NEW.item_id AND i.organization_id = NEW.organization_id
  )
  OR (
    NEW.supplier_id IS NOT NULL
    AND NOT EXISTS (
      SELECT 1 FROM sc_suppliers s
      WHERE s.id = NEW.supplier_id AND s.organization_id = NEW.organization_id
    )
  )
BEGIN
  SELECT RAISE(ABORT, 'SC_ITEM_LOT_TENANT_REFERENCE_MISMATCH');
END;

CREATE TRIGGER IF NOT EXISTS trg_sc_stock_reservations_tenant_refs_insert
BEFORE INSERT ON sc_stock_reservations
WHEN
  NOT EXISTS (
    SELECT 1 FROM sc_items i
    WHERE i.id = NEW.item_id AND i.organization_id = NEW.organization_id
  )
  OR NOT EXISTS (
    SELECT 1 FROM sc_warehouses w
    WHERE w.id = NEW.warehouse_id AND w.organization_id = NEW.organization_id
  )
  OR (
    NEW.bin_id IS NOT NULL
    AND NOT EXISTS (
      SELECT 1 FROM sc_bins b
      WHERE b.id = NEW.bin_id
        AND b.organization_id = NEW.organization_id
        AND b.warehouse_id = NEW.warehouse_id
    )
  )
  OR (
    NEW.lot_id IS NOT NULL
    AND NOT EXISTS (
      SELECT 1 FROM sc_item_lots l
      WHERE l.id = NEW.lot_id
        AND l.organization_id = NEW.organization_id
        AND l.item_id = NEW.item_id
    )
  )
BEGIN
  SELECT RAISE(ABORT, 'SC_STOCK_RESERVATION_TENANT_REFERENCE_MISMATCH');
END;

CREATE TRIGGER IF NOT EXISTS trg_sc_stock_reservations_tenant_refs_update
BEFORE UPDATE OF organization_id, item_id, warehouse_id, bin_id, lot_id ON sc_stock_reservations
WHEN
  NOT EXISTS (
    SELECT 1 FROM sc_items i
    WHERE i.id = NEW.item_id AND i.organization_id = NEW.organization_id
  )
  OR NOT EXISTS (
    SELECT 1 FROM sc_warehouses w
    WHERE w.id = NEW.warehouse_id AND w.organization_id = NEW.organization_id
  )
  OR (
    NEW.bin_id IS NOT NULL
    AND NOT EXISTS (
      SELECT 1 FROM sc_bins b
      WHERE b.id = NEW.bin_id
        AND b.organization_id = NEW.organization_id
        AND b.warehouse_id = NEW.warehouse_id
    )
  )
  OR (
    NEW.lot_id IS NOT NULL
    AND NOT EXISTS (
      SELECT 1 FROM sc_item_lots l
      WHERE l.id = NEW.lot_id
        AND l.organization_id = NEW.organization_id
        AND l.item_id = NEW.item_id
    )
  )
BEGIN
  SELECT RAISE(ABORT, 'SC_STOCK_RESERVATION_TENANT_REFERENCE_MISMATCH');
END;

CREATE TRIGGER IF NOT EXISTS trg_sc_inventory_ledger_tenant_refs_insert
BEFORE INSERT ON sc_inventory_ledger
WHEN
  (
    NEW.item_id IS NOT NULL
    AND NOT EXISTS (
      SELECT 1 FROM sc_items i
      WHERE i.id = NEW.item_id AND i.organization_id = NEW.organization_id
    )
  )
  OR (
    NEW.warehouse_id IS NOT NULL
    AND NOT EXISTS (
      SELECT 1 FROM sc_warehouses w
      WHERE w.id = NEW.warehouse_id AND w.organization_id = NEW.organization_id
    )
  )
  OR (
    NEW.bin_id IS NOT NULL
    AND NOT EXISTS (
      SELECT 1 FROM sc_bins b
      WHERE b.id = NEW.bin_id
        AND b.organization_id = NEW.organization_id
        AND b.warehouse_id = NEW.warehouse_id
    )
  )
  OR (
    NEW.lot_id IS NOT NULL
    AND NOT EXISTS (
      SELECT 1 FROM sc_item_lots l
      WHERE l.id = NEW.lot_id
        AND l.organization_id = NEW.organization_id
        AND (NEW.item_id IS NULL OR l.item_id = NEW.item_id)
    )
  )
BEGIN
  SELECT RAISE(ABORT, 'SC_INVENTORY_LEDGER_TENANT_REFERENCE_MISMATCH');
END;
