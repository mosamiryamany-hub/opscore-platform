CREATE UNIQUE INDEX IF NOT EXISTS uq_customers_org_id ON customers(organization_id, id);

CREATE TABLE IF NOT EXISTS sc_warehouses (
 id TEXT PRIMARY KEY, organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
 warehouse_code TEXT NOT NULL, name TEXT NOT NULL, sector_code TEXT NOT NULL DEFAULT 'general',
 country_code TEXT NOT NULL DEFAULT 'EG', timezone TEXT NOT NULL DEFAULT 'UTC', address_json TEXT NOT NULL DEFAULT '{}',
 status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','inactive')),
 created_by TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
 UNIQUE(organization_id,warehouse_code),
 UNIQUE(organization_id,id)
);
CREATE TABLE IF NOT EXISTS sc_bins (
 id TEXT PRIMARY KEY, organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
 warehouse_id TEXT NOT NULL REFERENCES sc_warehouses(id) ON DELETE CASCADE, bin_code TEXT NOT NULL,
 zone TEXT, capacity_units INTEGER CHECK(capacity_units IS NULL OR capacity_units>=0),
 status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','inactive')), created_at TEXT NOT NULL,
 UNIQUE(organization_id,warehouse_id,bin_code),
 UNIQUE(organization_id,id)
);
CREATE TABLE IF NOT EXISTS sc_items (
 id TEXT PRIMARY KEY, organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
 sku TEXT NOT NULL, name TEXT NOT NULL, description TEXT NOT NULL DEFAULT '',
 sector_code TEXT NOT NULL DEFAULT 'general', category_code TEXT NOT NULL DEFAULT 'general',
 item_type TEXT NOT NULL CHECK(item_type IN ('equipment','material','spare_part','consumable','service','digital')),
 unit_code TEXT NOT NULL DEFAULT 'unit', currency TEXT NOT NULL DEFAULT 'USD',
 list_price REAL NOT NULL DEFAULT 0 CHECK(list_price>=0), reorder_point REAL NOT NULL DEFAULT 0 CHECK(reorder_point>=0),
 track_lot INTEGER NOT NULL DEFAULT 0 CHECK(track_lot IN (0,1)), track_serial INTEGER NOT NULL DEFAULT 0 CHECK(track_serial IN (0,1)),
 attributes_json TEXT NOT NULL DEFAULT '{}', published INTEGER NOT NULL DEFAULT 0 CHECK(published IN (0,1)),
 active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)), created_by TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
 created_at TEXT NOT NULL, updated_at TEXT NOT NULL, UNIQUE(organization_id,sku),
 UNIQUE(organization_id,id)
);
CREATE TABLE IF NOT EXISTS sc_suppliers (
 id TEXT PRIMARY KEY, organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
 supplier_code TEXT NOT NULL, name TEXT NOT NULL, email TEXT, phone TEXT, country_code TEXT NOT NULL DEFAULT 'EG',
 tax_reference TEXT, status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','inactive','blocked')),
 metadata_json TEXT NOT NULL DEFAULT '{}', created_by TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
 created_at TEXT NOT NULL, updated_at TEXT NOT NULL, UNIQUE(organization_id,supplier_code),
 UNIQUE(organization_id,id)
);
CREATE TABLE IF NOT EXISTS sc_supplier_items (
 id TEXT PRIMARY KEY, organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
 supplier_id TEXT NOT NULL REFERENCES sc_suppliers(id) ON DELETE CASCADE,
 item_id TEXT NOT NULL REFERENCES sc_items(id) ON DELETE CASCADE, supplier_sku TEXT,
 unit_price REAL NOT NULL CHECK(unit_price>=0), currency TEXT NOT NULL DEFAULT 'USD',
 lead_days INTEGER NOT NULL DEFAULT 0 CHECK(lead_days>=0), minimum_order_qty REAL NOT NULL DEFAULT 1 CHECK(minimum_order_qty>0),
 active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)), created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
 UNIQUE(organization_id,supplier_id,item_id),
 UNIQUE(organization_id,id)
);
CREATE TABLE IF NOT EXISTS sc_stock_balances (
 id TEXT PRIMARY KEY, organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
 item_id TEXT NOT NULL REFERENCES sc_items(id) ON DELETE RESTRICT,
 warehouse_id TEXT NOT NULL REFERENCES sc_warehouses(id) ON DELETE RESTRICT,
 bin_id TEXT REFERENCES sc_bins(id) ON DELETE RESTRICT, on_hand REAL NOT NULL DEFAULT 0 CHECK(on_hand>=0),
 reserved REAL NOT NULL DEFAULT 0 CHECK(reserved>=0 AND reserved<=on_hand), updated_at TEXT NOT NULL,
 UNIQUE(organization_id,item_id,warehouse_id,bin_id),
 UNIQUE(organization_id,id)
);
CREATE TABLE IF NOT EXISTS sc_stock_transfers (
 id TEXT PRIMARY KEY, organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
 item_id TEXT NOT NULL REFERENCES sc_items(id) ON DELETE RESTRICT,
 from_warehouse_id TEXT NOT NULL REFERENCES sc_warehouses(id) ON DELETE RESTRICT,
 from_bin_id TEXT REFERENCES sc_bins(id) ON DELETE RESTRICT,
 to_warehouse_id TEXT NOT NULL REFERENCES sc_warehouses(id) ON DELETE RESTRICT,
 to_bin_id TEXT REFERENCES sc_bins(id) ON DELETE RESTRICT,
 quantity REAL NOT NULL CHECK(quantity>0), reason TEXT NOT NULL,
 actor_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT, created_at TEXT NOT NULL,
 CHECK(from_warehouse_id<>to_warehouse_id OR COALESCE(from_bin_id,'')<>COALESCE(to_bin_id,'')),
 UNIQUE(organization_id,id)
);
CREATE INDEX IF NOT EXISTS idx_sc_stock_transfers_item_time ON sc_stock_transfers(organization_id,item_id,created_at);
CREATE TABLE IF NOT EXISTS sc_stock_movements (
 id TEXT PRIMARY KEY, organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
 item_id TEXT NOT NULL REFERENCES sc_items(id) ON DELETE RESTRICT,
 warehouse_id TEXT NOT NULL REFERENCES sc_warehouses(id) ON DELETE RESTRICT, bin_id TEXT REFERENCES sc_bins(id) ON DELETE RESTRICT,
 movement_type TEXT NOT NULL CHECK(movement_type IN ('receipt','issue','adjustment','transfer_in','transfer_out','reservation','release')),
 quantity_delta REAL NOT NULL CHECK(quantity_delta<>0), balance_after REAL NOT NULL CHECK(balance_after>=0),
 lot_code TEXT, serial_number TEXT, reference_type TEXT, reference_id TEXT, unit_cost REAL CHECK(unit_cost IS NULL OR unit_cost>=0),
 currency TEXT, reason TEXT NOT NULL, actor_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT, created_at TEXT NOT NULL,
 UNIQUE(organization_id,id)
);
CREATE TABLE IF NOT EXISTS sc_purchase_orders (
 id TEXT PRIMARY KEY, organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
 po_number TEXT NOT NULL, supplier_id TEXT NOT NULL REFERENCES sc_suppliers(id) ON DELETE RESTRICT,
 status TEXT NOT NULL CHECK(status IN ('draft','submitted','approved','partially_received','received','cancelled')),
 currency TEXT NOT NULL, expected_delivery_at TEXT, notes TEXT NOT NULL DEFAULT '', subtotal REAL NOT NULL DEFAULT 0 CHECK(subtotal>=0),
 created_by TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT, approved_by TEXT REFERENCES users(id) ON DELETE RESTRICT,
 created_at TEXT NOT NULL, updated_at TEXT NOT NULL, UNIQUE(organization_id,po_number),
 UNIQUE(organization_id,id)
);
CREATE TABLE IF NOT EXISTS sc_purchase_order_lines (
 id TEXT PRIMARY KEY, organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
 purchase_order_id TEXT NOT NULL REFERENCES sc_purchase_orders(id) ON DELETE CASCADE,
 item_id TEXT NOT NULL REFERENCES sc_items(id) ON DELETE RESTRICT, quantity_ordered REAL NOT NULL CHECK(quantity_ordered>0),
 quantity_received REAL NOT NULL DEFAULT 0 CHECK(quantity_received>=0 AND quantity_received<=quantity_ordered),
 unit_cost REAL NOT NULL CHECK(unit_cost>=0), currency TEXT NOT NULL, created_at TEXT NOT NULL,
 UNIQUE(organization_id,id)
);
CREATE TABLE IF NOT EXISTS sc_goods_receipts (
 id TEXT PRIMARY KEY, organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
 receipt_number TEXT NOT NULL, purchase_order_id TEXT NOT NULL REFERENCES sc_purchase_orders(id) ON DELETE RESTRICT,
 warehouse_id TEXT NOT NULL REFERENCES sc_warehouses(id) ON DELETE RESTRICT,
 status TEXT NOT NULL CHECK(status IN ('posted','voided')), received_by TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
 created_at TEXT NOT NULL, UNIQUE(organization_id,receipt_number),
 UNIQUE(organization_id,id)
);
CREATE TABLE IF NOT EXISTS sc_goods_receipt_lines (
 id TEXT PRIMARY KEY, organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
 receipt_id TEXT NOT NULL REFERENCES sc_goods_receipts(id) ON DELETE CASCADE,
 po_line_id TEXT NOT NULL REFERENCES sc_purchase_order_lines(id) ON DELETE RESTRICT,
 item_id TEXT NOT NULL REFERENCES sc_items(id) ON DELETE RESTRICT, bin_id TEXT REFERENCES sc_bins(id) ON DELETE RESTRICT,
 quantity REAL NOT NULL CHECK(quantity>0), lot_code TEXT, serial_number TEXT, created_at TEXT NOT NULL,
 UNIQUE(organization_id,id)
);
CREATE TABLE IF NOT EXISTS sc_customer_orders (
 id TEXT PRIMARY KEY, organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
 order_number TEXT NOT NULL, customer_id TEXT NOT NULL REFERENCES customers(id) ON DELETE RESTRICT,
 source TEXT NOT NULL CHECK(source IN ('marketplace','customer_portal','admin')),
 status TEXT NOT NULL CHECK(status IN ('submitted','accepted','processing','ready_to_ship','shipped','delivered','cancelled')),
 currency TEXT NOT NULL, subtotal REAL NOT NULL CHECK(subtotal>=0), tax REAL NOT NULL DEFAULT 0 CHECK(tax>=0),
 total REAL NOT NULL CHECK(total>=0), requested_delivery_at TEXT, shipping_address_json TEXT NOT NULL DEFAULT '{}',
 notes TEXT NOT NULL DEFAULT '', created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
 created_at TEXT NOT NULL, updated_at TEXT NOT NULL, UNIQUE(organization_id,order_number),
 UNIQUE(organization_id,id)
);
CREATE TABLE IF NOT EXISTS sc_customer_order_lines (
 id TEXT PRIMARY KEY, organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
 order_id TEXT NOT NULL REFERENCES sc_customer_orders(id) ON DELETE CASCADE,
 item_id TEXT NOT NULL REFERENCES sc_items(id) ON DELETE RESTRICT, supplier_id TEXT REFERENCES sc_suppliers(id) ON DELETE SET NULL,
 quantity REAL NOT NULL CHECK(quantity>0), unit_price REAL NOT NULL CHECK(unit_price>=0),
 line_total REAL NOT NULL CHECK(line_total>=0), currency TEXT NOT NULL, created_at TEXT NOT NULL,
 UNIQUE(organization_id,id)
);
CREATE INDEX IF NOT EXISTS idx_sc_stock_org_item ON sc_stock_balances(organization_id,item_id,warehouse_id);
CREATE INDEX IF NOT EXISTS idx_sc_movements_org_item_time ON sc_stock_movements(organization_id,item_id,created_at);
CREATE INDEX IF NOT EXISTS idx_sc_po_org_status ON sc_purchase_orders(organization_id,status,created_at);
CREATE INDEX IF NOT EXISTS idx_sc_orders_org_customer ON sc_customer_orders(organization_id,customer_id,status,created_at);
CREATE INDEX IF NOT EXISTS idx_sc_items_catalog ON sc_items(organization_id,published,active,sector_code,category_code);
CREATE TABLE IF NOT EXISTS sc_customer_order_events (
 id TEXT PRIMARY KEY, organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
 order_id TEXT NOT NULL REFERENCES sc_customer_orders(id) ON DELETE CASCADE,
 event_type TEXT NOT NULL, from_status TEXT, to_status TEXT, actor_type TEXT NOT NULL CHECK(actor_type IN ('staff','customer','system')),
 actor_user_id TEXT REFERENCES users(id) ON DELETE SET NULL, note TEXT NOT NULL DEFAULT '',
 metadata_json TEXT NOT NULL DEFAULT '{}', created_at TEXT NOT NULL,
 UNIQUE(organization_id,id)
);
CREATE TABLE IF NOT EXISTS sc_shipments (
 id TEXT PRIMARY KEY, organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
 order_id TEXT NOT NULL REFERENCES sc_customer_orders(id) ON DELETE CASCADE,
 carrier TEXT NOT NULL, tracking_number TEXT NOT NULL, tracking_url TEXT,
 shipment_status TEXT NOT NULL CHECK(shipment_status IN ('in_transit','delivered','exception')),
 shipped_at TEXT NOT NULL, delivered_at TEXT, created_by TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
 created_at TEXT NOT NULL, updated_at TEXT NOT NULL, UNIQUE(organization_id,order_id),
 UNIQUE(organization_id,id)
);
CREATE INDEX IF NOT EXISTS idx_sc_order_events_timeline ON sc_customer_order_events(organization_id,order_id,created_at);
CREATE INDEX IF NOT EXISTS idx_sc_shipments_tracking ON sc_shipments(organization_id,tracking_number);
CREATE UNIQUE INDEX IF NOT EXISTS uq_sc_stock_balance_slot ON sc_stock_balances(organization_id,item_id,warehouse_id,COALESCE(bin_id,''));

CREATE UNIQUE INDEX IF NOT EXISTS uq_sc_stock_balance_slot ON sc_stock_balances(organization_id,item_id,warehouse_id,COALESCE(bin_id,''));

CREATE TRIGGER IF NOT EXISTS trg_sc_stock_movements_no_update BEFORE UPDATE ON sc_stock_movements BEGIN SELECT RAISE(ABORT,'IMMUTABLE_STOCK_LEDGER'); END;
CREATE TRIGGER IF NOT EXISTS trg_sc_stock_movements_no_delete BEFORE DELETE ON sc_stock_movements BEGIN SELECT RAISE(ABORT,'IMMUTABLE_STOCK_LEDGER'); END;
CREATE TRIGGER IF NOT EXISTS trg_sc_stock_transfers_no_update BEFORE UPDATE ON sc_stock_transfers BEGIN SELECT RAISE(ABORT,'IMMUTABLE_STOCK_TRANSFER'); END;
CREATE TRIGGER IF NOT EXISTS trg_sc_stock_transfers_no_delete BEFORE DELETE ON sc_stock_transfers BEGIN SELECT RAISE(ABORT,'IMMUTABLE_STOCK_TRANSFER'); END;
CREATE TRIGGER IF NOT EXISTS trg_sc_customer_order_events_no_update BEFORE UPDATE ON sc_customer_order_events BEGIN SELECT RAISE(ABORT,'IMMUTABLE_ORDER_TIMELINE'); END;
CREATE TRIGGER IF NOT EXISTS trg_sc_customer_order_events_no_delete BEFORE DELETE ON sc_customer_order_events BEGIN SELECT RAISE(ABORT,'IMMUTABLE_ORDER_TIMELINE'); END;
-- Covering indexes for every foreign key this migration adds to users(id).
CREATE INDEX IF NOT EXISTS idx_fk_sc_warehouses_created_by ON sc_warehouses(created_by);
CREATE INDEX IF NOT EXISTS idx_fk_sc_items_created_by ON sc_items(created_by);
CREATE INDEX IF NOT EXISTS idx_fk_sc_suppliers_created_by ON sc_suppliers(created_by);
CREATE INDEX IF NOT EXISTS idx_fk_sc_stock_transfers_actor_user_id ON sc_stock_transfers(actor_user_id);
CREATE INDEX IF NOT EXISTS idx_fk_sc_purchase_orders_created_by ON sc_purchase_orders(created_by);
CREATE INDEX IF NOT EXISTS idx_fk_sc_purchase_orders_approved_by ON sc_purchase_orders(approved_by);
CREATE INDEX IF NOT EXISTS idx_fk_sc_stock_movements_actor_user_id ON sc_stock_movements(actor_user_id);
CREATE INDEX IF NOT EXISTS idx_fk_sc_goods_receipts_received_by ON sc_goods_receipts(received_by);
CREATE INDEX IF NOT EXISTS idx_fk_sc_customer_orders_created_by ON sc_customer_orders(created_by);
CREATE INDEX IF NOT EXISTS idx_fk_sc_customer_order_events_actor_user_id ON sc_customer_order_events(actor_user_id);
CREATE INDEX IF NOT EXISTS idx_fk_sc_shipments_created_by ON sc_shipments(created_by);
