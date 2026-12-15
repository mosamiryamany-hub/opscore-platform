-- Forward migration 093: add tenant-composite foreign keys without rewriting historical 091.
-- Existing rows are copied transactionally by db.js migrate33; FK violations abort and roll back.
CREATE TABLE IF NOT EXISTS sc_item_lots (
 id TEXT PRIMARY KEY,
 organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
 item_id TEXT NOT NULL,
 lot_code TEXT, serial_number TEXT,
 expiry_date TEXT, warranty_until TEXT,
 supplier_id TEXT, unit_cost REAL CHECK(unit_cost IS NULL OR unit_cost>=0), currency TEXT,
 metadata_json TEXT NOT NULL DEFAULT '{}',
 created_at TEXT NOT NULL DEFAULT (datetime('now')),
 CHECK(lot_code IS NOT NULL OR serial_number IS NOT NULL),
 UNIQUE(organization_id,id),
 FOREIGN KEY (organization_id,item_id) REFERENCES sc_items(organization_id,id) ON DELETE RESTRICT,
 FOREIGN KEY (organization_id,supplier_id) REFERENCES sc_suppliers(organization_id,id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS idx_fk_sc_item_lots_item_id ON sc_item_lots(organization_id,item_id);
CREATE INDEX IF NOT EXISTS idx_fk_sc_item_lots_supplier_id ON sc_item_lots(organization_id,supplier_id);
CREATE UNIQUE INDEX IF NOT EXISTS uq_sc_item_lots_identity
 ON sc_item_lots(organization_id,item_id,COALESCE(lot_code,''),COALESCE(serial_number,''));

CREATE TABLE IF NOT EXISTS sc_stock_reservations (
 id TEXT PRIMARY KEY,
 organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
 item_id TEXT NOT NULL, warehouse_id TEXT NOT NULL, bin_id TEXT, lot_id TEXT,
 quantity REAL NOT NULL CHECK(quantity>0),
 status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','released','consumed')),
 reference_type TEXT NOT NULL, reference_id TEXT NOT NULL,
 idempotency_key TEXT NOT NULL,
 actor_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
 created_at TEXT NOT NULL DEFAULT (datetime('now')), released_at TEXT,
 UNIQUE(organization_id,idempotency_key),
 UNIQUE(organization_id,id),
 FOREIGN KEY (organization_id,item_id) REFERENCES sc_items(organization_id,id) ON DELETE RESTRICT,
 FOREIGN KEY (organization_id,warehouse_id) REFERENCES sc_warehouses(organization_id,id) ON DELETE RESTRICT,
 FOREIGN KEY (organization_id,bin_id) REFERENCES sc_bins(organization_id,id) ON DELETE RESTRICT,
 FOREIGN KEY (organization_id,lot_id) REFERENCES sc_item_lots(organization_id,id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS idx_fk_sc_stock_reservations_item_id ON sc_stock_reservations(organization_id,item_id);
CREATE INDEX IF NOT EXISTS idx_fk_sc_stock_reservations_warehouse_id ON sc_stock_reservations(organization_id,warehouse_id);
CREATE INDEX IF NOT EXISTS idx_fk_sc_stock_reservations_bin_id ON sc_stock_reservations(organization_id,bin_id);
CREATE INDEX IF NOT EXISTS idx_fk_sc_stock_reservations_lot_id ON sc_stock_reservations(organization_id,lot_id);
CREATE INDEX IF NOT EXISTS idx_fk_sc_stock_reservations_actor_user_id ON sc_stock_reservations(actor_user_id);

CREATE TABLE IF NOT EXISTS sc_inventory_ledger (
 id TEXT PRIMARY KEY,
 organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
 item_id TEXT, warehouse_id TEXT, bin_id TEXT, lot_id TEXT,
 entry_type TEXT NOT NULL CHECK(entry_type IN ('receipt','issue','adjustment','transfer_in','transfer_out','reservation','release','consumption')),
 quantity_delta REAL NOT NULL CHECK(quantity_delta<>0),
 balance_after REAL NOT NULL CHECK(balance_after>=0),
 reference_type TEXT, reference_id TEXT,
 idempotency_key TEXT NOT NULL,
 actor_user_id TEXT REFERENCES users(id) ON DELETE RESTRICT,
 payload_json TEXT NOT NULL DEFAULT '{}',
 created_at TEXT NOT NULL DEFAULT (datetime('now')),
 UNIQUE(organization_id,idempotency_key,entry_type),
 UNIQUE(organization_id,id),
 FOREIGN KEY (organization_id,item_id) REFERENCES sc_items(organization_id,id) ON DELETE RESTRICT,
 FOREIGN KEY (organization_id,warehouse_id) REFERENCES sc_warehouses(organization_id,id) ON DELETE RESTRICT,
 FOREIGN KEY (organization_id,bin_id) REFERENCES sc_bins(organization_id,id) ON DELETE RESTRICT,
 FOREIGN KEY (organization_id,lot_id) REFERENCES sc_item_lots(organization_id,id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS idx_fk_sc_inventory_ledger_item_id ON sc_inventory_ledger(organization_id,item_id);
CREATE INDEX IF NOT EXISTS idx_fk_sc_inventory_ledger_warehouse_id ON sc_inventory_ledger(organization_id,warehouse_id);
CREATE INDEX IF NOT EXISTS idx_fk_sc_inventory_ledger_bin_id ON sc_inventory_ledger(organization_id,bin_id);
CREATE INDEX IF NOT EXISTS idx_fk_sc_inventory_ledger_lot_id ON sc_inventory_ledger(organization_id,lot_id);
CREATE INDEX IF NOT EXISTS idx_fk_sc_inventory_ledger_actor_user_id ON sc_inventory_ledger(actor_user_id);
CREATE INDEX IF NOT EXISTS idx_sc_ledger_org_time ON sc_inventory_ledger(organization_id,created_at);
CREATE INDEX IF NOT EXISTS idx_sc_ledger_item_time ON sc_inventory_ledger(organization_id,item_id,created_at);
CREATE INDEX IF NOT EXISTS idx_sc_reservations_ref ON sc_stock_reservations(organization_id,reference_type,reference_id,status);

CREATE TRIGGER IF NOT EXISTS trg_sc_ledger_no_update
BEFORE UPDATE ON sc_inventory_ledger
BEGIN SELECT RAISE(ABORT,'SC_LEDGER_APPEND_ONLY'); END;
CREATE TRIGGER IF NOT EXISTS trg_sc_ledger_no_delete
BEFORE DELETE ON sc_inventory_ledger
BEGIN SELECT RAISE(ABORT,'SC_LEDGER_APPEND_ONLY'); END;

-- Preserve the stronger same-parent relationship checks from the earlier selective harvest.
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
