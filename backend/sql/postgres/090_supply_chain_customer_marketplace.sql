
BEGIN;
DO $preflight$
BEGIN
 IF pg_catalog.to_regprocedure('public.opscore_current_tenant()') IS NULL THEN
  RAISE EXCEPTION 'OPSC_SUPPLY_TENANT_CONTEXT_REQUIRED';
 END IF;
END $preflight$;
-- Composite tenant FK target for sc_customer_orders (organization_id, customer_id)
CREATE UNIQUE INDEX IF NOT EXISTS uq_customers_org_id ON public.customers(organization_id, id);
CREATE TABLE IF NOT EXISTS public.sc_warehouses (
 id text PRIMARY KEY, organization_id text NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
 warehouse_code text NOT NULL, name text NOT NULL, sector_code text NOT NULL DEFAULT 'general',
 country_code text NOT NULL DEFAULT 'EG', timezone text NOT NULL DEFAULT 'UTC', address_json text NOT NULL DEFAULT '{}',
 status text NOT NULL DEFAULT 'active' CHECK(status IN ('active','inactive')),
 created_by text NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT, created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(), UNIQUE(organization_id,warehouse_code),
 UNIQUE(organization_id,id)
);
CREATE TABLE IF NOT EXISTS public.sc_bins (
 id text PRIMARY KEY, organization_id text NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
 warehouse_id text NOT NULL , bin_code text NOT NULL,
 zone text, capacity_units integer CHECK(capacity_units IS NULL OR capacity_units>=0),
 status text NOT NULL DEFAULT 'active' CHECK(status IN ('active','inactive')), created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(organization_id,warehouse_id,bin_code),
 UNIQUE(organization_id,id),
 FOREIGN KEY (organization_id,warehouse_id) REFERENCES public.sc_warehouses(organization_id, id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_fk_sc_bins_warehouse_id ON public.sc_bins(organization_id,warehouse_id);
CREATE TABLE IF NOT EXISTS public.sc_items (
 id text PRIMARY KEY, organization_id text NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
 sku text NOT NULL, name text NOT NULL, description text NOT NULL DEFAULT '',
 sector_code text NOT NULL DEFAULT 'general', category_code text NOT NULL DEFAULT 'general',
 item_type text NOT NULL CHECK(item_type IN ('equipment','material','spare_part','consumable','service','digital')),
 unit_code text NOT NULL DEFAULT 'unit', currency text NOT NULL DEFAULT 'USD',
 list_price numeric(20,6) NOT NULL DEFAULT 0 CHECK(list_price>=0), reorder_point numeric(20,6) NOT NULL DEFAULT 0 CHECK(reorder_point>=0),
 track_lot smallint NOT NULL DEFAULT 0 CHECK(track_lot IN (0,1)), track_serial smallint NOT NULL DEFAULT 0 CHECK(track_serial IN (0,1)), attributes_json text NOT NULL DEFAULT '{}',
 published smallint NOT NULL DEFAULT 0 CHECK(published IN (0,1)), active smallint NOT NULL DEFAULT 1 CHECK(active IN (0,1)),
 created_by text NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT, created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(), UNIQUE(organization_id,sku),
 UNIQUE(organization_id,id)
);
CREATE TABLE IF NOT EXISTS public.sc_suppliers (
 id text PRIMARY KEY, organization_id text NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
 supplier_code text NOT NULL, name text NOT NULL, email text, phone text, country_code text NOT NULL DEFAULT 'EG',
 tax_reference text, status text NOT NULL DEFAULT 'active' CHECK(status IN ('active','inactive','blocked')),
 metadata_json text NOT NULL DEFAULT '{}', created_by text NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(), UNIQUE(organization_id,supplier_code),
 UNIQUE(organization_id,id)
);
CREATE TABLE IF NOT EXISTS public.sc_supplier_items (
 id text PRIMARY KEY, organization_id text NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
 supplier_id text NOT NULL , item_id text NOT NULL ,
 supplier_sku text, unit_price numeric(20,6) NOT NULL CHECK(unit_price>=0), currency text NOT NULL DEFAULT 'USD',
 lead_days integer NOT NULL DEFAULT 0 CHECK(lead_days>=0), minimum_order_qty numeric(20,6) NOT NULL DEFAULT 1 CHECK(minimum_order_qty>0),
 active smallint NOT NULL DEFAULT 1 CHECK(active IN (0,1)), created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(organization_id,supplier_id,item_id),
 UNIQUE(organization_id,id),
 FOREIGN KEY (organization_id,supplier_id) REFERENCES public.sc_suppliers(organization_id, id) ON DELETE CASCADE,
 FOREIGN KEY (organization_id,item_id) REFERENCES public.sc_items(organization_id, id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_fk_sc_supplier_items_supplier_id ON public.sc_supplier_items(organization_id,supplier_id);
CREATE INDEX IF NOT EXISTS idx_fk_sc_supplier_items_item_id ON public.sc_supplier_items(organization_id,item_id);
CREATE TABLE IF NOT EXISTS public.sc_stock_balances (
 id text PRIMARY KEY, organization_id text NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
 item_id text NOT NULL , warehouse_id text NOT NULL ,
 bin_id text , on_hand numeric(20,6) NOT NULL DEFAULT 0 CHECK(on_hand>=0),
 reserved numeric(20,6) NOT NULL DEFAULT 0 CHECK(reserved>=0 AND reserved<=on_hand), updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(organization_id,item_id,warehouse_id,bin_id),
 UNIQUE(organization_id,id),
 FOREIGN KEY (organization_id,item_id) REFERENCES public.sc_items(organization_id, id) ON DELETE RESTRICT,
 FOREIGN KEY (organization_id,warehouse_id) REFERENCES public.sc_warehouses(organization_id, id) ON DELETE RESTRICT,
 FOREIGN KEY (organization_id,bin_id) REFERENCES public.sc_bins(organization_id, id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS idx_fk_sc_stock_balances_item_id ON public.sc_stock_balances(organization_id,item_id);
CREATE INDEX IF NOT EXISTS idx_fk_sc_stock_balances_warehouse_id ON public.sc_stock_balances(organization_id,warehouse_id);
CREATE INDEX IF NOT EXISTS idx_fk_sc_stock_balances_bin_id ON public.sc_stock_balances(organization_id,bin_id);
CREATE TABLE IF NOT EXISTS public.sc_stock_transfers (
 id text PRIMARY KEY, organization_id text NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
 item_id text NOT NULL ,
 from_warehouse_id text NOT NULL ,
 from_bin_id text ,
 to_warehouse_id text NOT NULL ,
 to_bin_id text ,
 quantity numeric(20,6) NOT NULL CHECK(quantity>0), reason text NOT NULL,
 actor_user_id text NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT, created_at timestamptz NOT NULL DEFAULT now(),
 CHECK(from_warehouse_id<>to_warehouse_id OR COALESCE(from_bin_id,'')<>COALESCE(to_bin_id,'')),
 UNIQUE(organization_id,id),
 FOREIGN KEY (organization_id,item_id) REFERENCES public.sc_items(organization_id, id) ON DELETE RESTRICT,
 FOREIGN KEY (organization_id,from_warehouse_id) REFERENCES public.sc_warehouses(organization_id, id) ON DELETE RESTRICT,
 FOREIGN KEY (organization_id,from_bin_id) REFERENCES public.sc_bins(organization_id, id) ON DELETE RESTRICT,
 FOREIGN KEY (organization_id,to_warehouse_id) REFERENCES public.sc_warehouses(organization_id, id) ON DELETE RESTRICT,
 FOREIGN KEY (organization_id,to_bin_id) REFERENCES public.sc_bins(organization_id, id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS idx_fk_sc_stock_transfers_item_id ON public.sc_stock_transfers(organization_id,item_id);
CREATE INDEX IF NOT EXISTS idx_fk_sc_stock_transfers_from_warehouse_id ON public.sc_stock_transfers(organization_id,from_warehouse_id);
CREATE INDEX IF NOT EXISTS idx_fk_sc_stock_transfers_from_bin_id ON public.sc_stock_transfers(organization_id,from_bin_id);
CREATE INDEX IF NOT EXISTS idx_fk_sc_stock_transfers_to_warehouse_id ON public.sc_stock_transfers(organization_id,to_warehouse_id);
CREATE INDEX IF NOT EXISTS idx_fk_sc_stock_transfers_to_bin_id ON public.sc_stock_transfers(organization_id,to_bin_id);
CREATE INDEX IF NOT EXISTS idx_sc_stock_transfers_item_time ON public.sc_stock_transfers(organization_id,item_id,created_at);
CREATE TABLE IF NOT EXISTS public.sc_stock_movements (
 id text PRIMARY KEY, organization_id text NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
 item_id text NOT NULL , warehouse_id text NOT NULL ,
 bin_id text ,
 movement_type text NOT NULL CHECK(movement_type IN ('receipt','issue','adjustment','transfer_in','transfer_out','reservation','release')),
 quantity_delta numeric(20,6) NOT NULL CHECK(quantity_delta<>0), balance_after numeric(20,6) NOT NULL CHECK(balance_after>=0),
 lot_code text, serial_number text, reference_type text, reference_id text, unit_cost numeric(20,6) CHECK(unit_cost IS NULL OR unit_cost>=0),
 currency text, reason text NOT NULL, actor_user_id text NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT, created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(organization_id,id),
 FOREIGN KEY (organization_id,item_id) REFERENCES public.sc_items(organization_id, id) ON DELETE RESTRICT,
 FOREIGN KEY (organization_id,warehouse_id) REFERENCES public.sc_warehouses(organization_id, id) ON DELETE RESTRICT,
 FOREIGN KEY (organization_id,bin_id) REFERENCES public.sc_bins(organization_id, id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS idx_fk_sc_stock_movements_item_id ON public.sc_stock_movements(organization_id,item_id);
CREATE INDEX IF NOT EXISTS idx_fk_sc_stock_movements_warehouse_id ON public.sc_stock_movements(organization_id,warehouse_id);
CREATE INDEX IF NOT EXISTS idx_fk_sc_stock_movements_bin_id ON public.sc_stock_movements(organization_id,bin_id);
CREATE TABLE IF NOT EXISTS public.sc_purchase_orders (
 id text PRIMARY KEY, organization_id text NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
 po_number text NOT NULL, supplier_id text NOT NULL ,
 status text NOT NULL CHECK(status IN ('draft','submitted','approved','partially_received','received','cancelled')),
 currency text NOT NULL, expected_delivery_at timestamptz, notes text NOT NULL DEFAULT '', subtotal numeric(20,6) NOT NULL DEFAULT 0 CHECK(subtotal>=0),
 created_by text NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT, approved_by text REFERENCES public.users(id) ON DELETE RESTRICT,
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(), UNIQUE(organization_id,po_number),
 UNIQUE(organization_id,id),
 FOREIGN KEY (organization_id,supplier_id) REFERENCES public.sc_suppliers(organization_id, id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS idx_fk_sc_purchase_orders_supplier_id ON public.sc_purchase_orders(organization_id,supplier_id);
CREATE TABLE IF NOT EXISTS public.sc_purchase_order_lines (
 id text PRIMARY KEY, organization_id text NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
 purchase_order_id text NOT NULL , item_id text NOT NULL ,
 quantity_ordered numeric(20,6) NOT NULL CHECK(quantity_ordered>0), quantity_received numeric(20,6) NOT NULL DEFAULT 0 CHECK(quantity_received>=0 AND quantity_received<=quantity_ordered),
 unit_cost numeric(20,6) NOT NULL CHECK(unit_cost>=0), currency text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(organization_id,id),
 FOREIGN KEY (organization_id,purchase_order_id) REFERENCES public.sc_purchase_orders(organization_id, id) ON DELETE CASCADE,
 FOREIGN KEY (organization_id,item_id) REFERENCES public.sc_items(organization_id, id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS idx_fk_sc_purchase_order_lines_purchase_order_id ON public.sc_purchase_order_lines(organization_id,purchase_order_id);
CREATE INDEX IF NOT EXISTS idx_fk_sc_purchase_order_lines_item_id ON public.sc_purchase_order_lines(organization_id,item_id);
CREATE TABLE IF NOT EXISTS public.sc_goods_receipts (
 id text PRIMARY KEY, organization_id text NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
 receipt_number text NOT NULL, purchase_order_id text NOT NULL ,
 warehouse_id text NOT NULL , status text NOT NULL CHECK(status IN ('posted','voided')),
 received_by text NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT, created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(organization_id,receipt_number),
 UNIQUE(organization_id,id),
 FOREIGN KEY (organization_id,purchase_order_id) REFERENCES public.sc_purchase_orders(organization_id, id) ON DELETE RESTRICT,
 FOREIGN KEY (organization_id,warehouse_id) REFERENCES public.sc_warehouses(organization_id, id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS idx_fk_sc_goods_receipts_purchase_order_id ON public.sc_goods_receipts(organization_id,purchase_order_id);
CREATE INDEX IF NOT EXISTS idx_fk_sc_goods_receipts_warehouse_id ON public.sc_goods_receipts(organization_id,warehouse_id);
CREATE TABLE IF NOT EXISTS public.sc_goods_receipt_lines (
 id text PRIMARY KEY, organization_id text NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
 receipt_id text NOT NULL ,
 po_line_id text NOT NULL , item_id text NOT NULL ,
 bin_id text , quantity numeric(20,6) NOT NULL CHECK(quantity>0), lot_code text, serial_number text,
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(organization_id,id),
 FOREIGN KEY (organization_id,receipt_id) REFERENCES public.sc_goods_receipts(organization_id, id) ON DELETE CASCADE,
 FOREIGN KEY (organization_id,po_line_id) REFERENCES public.sc_purchase_order_lines(organization_id, id) ON DELETE RESTRICT,
 FOREIGN KEY (organization_id,item_id) REFERENCES public.sc_items(organization_id, id) ON DELETE RESTRICT,
 FOREIGN KEY (organization_id,bin_id) REFERENCES public.sc_bins(organization_id, id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS idx_fk_sc_goods_receipt_lines_receipt_id ON public.sc_goods_receipt_lines(organization_id,receipt_id);
CREATE INDEX IF NOT EXISTS idx_fk_sc_goods_receipt_lines_po_line_id ON public.sc_goods_receipt_lines(organization_id,po_line_id);
CREATE INDEX IF NOT EXISTS idx_fk_sc_goods_receipt_lines_item_id ON public.sc_goods_receipt_lines(organization_id,item_id);
CREATE INDEX IF NOT EXISTS idx_fk_sc_goods_receipt_lines_bin_id ON public.sc_goods_receipt_lines(organization_id,bin_id);
CREATE TABLE IF NOT EXISTS public.sc_customer_orders (
 id text PRIMARY KEY, organization_id text NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
 order_number text NOT NULL, customer_id text NOT NULL ,
 source text NOT NULL CHECK(source IN ('marketplace','customer_portal','admin')),
 status text NOT NULL CHECK(status IN ('submitted','accepted','processing','ready_to_ship','shipped','delivered','cancelled')),
 currency text NOT NULL, subtotal numeric(20,6) NOT NULL CHECK(subtotal>=0), tax numeric(20,6) NOT NULL DEFAULT 0 CHECK(tax>=0),
 total numeric(20,6) NOT NULL CHECK(total>=0), requested_delivery_at timestamptz, shipping_address_json text NOT NULL DEFAULT '{}',
 notes text NOT NULL DEFAULT '', created_by text REFERENCES public.users(id) ON DELETE SET NULL,
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(), UNIQUE(organization_id,order_number),
 UNIQUE(organization_id,id),
 FOREIGN KEY (organization_id,customer_id) REFERENCES public.customers(organization_id, id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS idx_fk_sc_customer_orders_customer_id ON public.sc_customer_orders(organization_id,customer_id);
CREATE TABLE IF NOT EXISTS public.sc_customer_order_lines (
 id text PRIMARY KEY, organization_id text NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
 order_id text NOT NULL , item_id text NOT NULL ,
 supplier_id text , quantity numeric(20,6) NOT NULL CHECK(quantity>0),
 unit_price numeric(20,6) NOT NULL CHECK(unit_price>=0), line_total numeric(20,6) NOT NULL CHECK(line_total>=0),
 currency text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(organization_id,id),
 FOREIGN KEY (organization_id,order_id) REFERENCES public.sc_customer_orders(organization_id, id) ON DELETE CASCADE,
 FOREIGN KEY (organization_id,item_id) REFERENCES public.sc_items(organization_id, id) ON DELETE RESTRICT,
 FOREIGN KEY (organization_id,supplier_id) REFERENCES public.sc_suppliers(organization_id, id) ON DELETE SET NULL (supplier_id)
);
CREATE INDEX IF NOT EXISTS idx_fk_sc_customer_order_lines_order_id ON public.sc_customer_order_lines(organization_id,order_id);
CREATE INDEX IF NOT EXISTS idx_fk_sc_customer_order_lines_item_id ON public.sc_customer_order_lines(organization_id,item_id);
CREATE INDEX IF NOT EXISTS idx_fk_sc_customer_order_lines_supplier_id ON public.sc_customer_order_lines(organization_id,supplier_id);
CREATE INDEX IF NOT EXISTS idx_sc_stock_org_item ON public.sc_stock_balances(organization_id,item_id,warehouse_id);
CREATE INDEX IF NOT EXISTS idx_sc_movements_org_item_time ON public.sc_stock_movements(organization_id,item_id,created_at);
CREATE INDEX IF NOT EXISTS idx_sc_po_org_status ON public.sc_purchase_orders(organization_id,status,created_at);
CREATE INDEX IF NOT EXISTS idx_sc_orders_org_customer ON public.sc_customer_orders(organization_id,customer_id,status,created_at);
CREATE INDEX IF NOT EXISTS idx_sc_items_catalog ON public.sc_items(organization_id,published,active,sector_code,category_code);
CREATE TABLE IF NOT EXISTS public.sc_customer_order_events (
 id text PRIMARY KEY, organization_id text NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
 order_id text NOT NULL ,
 event_type text NOT NULL, from_status text, to_status text, actor_type text NOT NULL CHECK(actor_type IN ('staff','customer','system')),
 actor_user_id text REFERENCES public.users(id) ON DELETE SET NULL, note text NOT NULL DEFAULT '',
 metadata_json text NOT NULL DEFAULT '{}', created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(organization_id,id),
 FOREIGN KEY (organization_id,order_id) REFERENCES public.sc_customer_orders(organization_id, id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_fk_sc_customer_order_events_order_id ON public.sc_customer_order_events(organization_id,order_id);
CREATE TABLE IF NOT EXISTS public.sc_shipments (
 id text PRIMARY KEY, organization_id text NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
 order_id text NOT NULL ,
 carrier text NOT NULL, tracking_number text NOT NULL, tracking_url text,
 shipment_status text NOT NULL CHECK(shipment_status IN ('in_transit','delivered','exception')),
 shipped_at timestamptz NOT NULL DEFAULT now(), delivered_at timestamptz,
 created_by text NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(), UNIQUE(organization_id,order_id),
 UNIQUE(organization_id,id),
 FOREIGN KEY (organization_id,order_id) REFERENCES public.sc_customer_orders(organization_id, id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_fk_sc_shipments_order_id ON public.sc_shipments(organization_id,order_id);
CREATE INDEX IF NOT EXISTS idx_sc_order_events_timeline ON public.sc_customer_order_events(organization_id,order_id,created_at);
CREATE INDEX IF NOT EXISTS idx_sc_shipments_tracking ON public.sc_shipments(organization_id,tracking_number);
CREATE UNIQUE INDEX IF NOT EXISTS uq_sc_stock_balance_slot ON public.sc_stock_balances(organization_id,item_id,warehouse_id,COALESCE(bin_id,''));

DO $rls$
DECLARE t text;
BEGIN
 FOREACH t IN ARRAY ARRAY['sc_warehouses','sc_bins','sc_items','sc_suppliers','sc_supplier_items','sc_stock_balances','sc_stock_transfers','sc_stock_movements','sc_purchase_orders','sc_purchase_order_lines','sc_goods_receipts','sc_goods_receipt_lines','sc_customer_orders','sc_customer_order_lines','sc_customer_order_events','sc_shipments']
 LOOP
  EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY',t);
  EXECUTE format('CREATE POLICY opscore_tenant_isolation ON public.%I USING (organization_id::text = public.opscore_current_tenant()) WITH CHECK (organization_id::text = public.opscore_current_tenant())',t);
  EXECUTE format('CREATE POLICY opscore_tenant_boundary_guard ON public.%I AS RESTRICTIVE USING (organization_id::text = public.opscore_current_tenant()) WITH CHECK (organization_id::text = public.opscore_current_tenant())',t);
  EXECUTE format('REVOKE ALL PRIVILEGES ON TABLE public.%I FROM PUBLIC',t);
  IF EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname='opscore_runtime') THEN
   IF t IN ('sc_stock_movements','sc_stock_transfers','sc_customer_order_events') THEN
    EXECUTE format('REVOKE UPDATE, DELETE ON TABLE public.%I FROM opscore_runtime',t);
    EXECUTE format('GRANT SELECT, INSERT ON TABLE public.%I TO opscore_runtime',t);
   ELSE
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.%I TO opscore_runtime',t);
   END IF;
  END IF;
 END LOOP;
END $rls$;
CREATE UNIQUE INDEX IF NOT EXISTS uq_sc_stock_balance_slot ON public.sc_stock_balances(organization_id,item_id,warehouse_id,COALESCE(bin_id,''));
-- Covering indexes for every foreign key this migration adds to public.users(id):
-- the contract gate fails on a foreign key with no supporting index.
CREATE INDEX IF NOT EXISTS idx_fk_sc_warehouses_created_by ON public.sc_warehouses(created_by);
CREATE INDEX IF NOT EXISTS idx_fk_sc_items_created_by ON public.sc_items(created_by);
CREATE INDEX IF NOT EXISTS idx_fk_sc_suppliers_created_by ON public.sc_suppliers(created_by);
CREATE INDEX IF NOT EXISTS idx_fk_sc_stock_transfers_actor_user_id ON public.sc_stock_transfers(actor_user_id);
CREATE INDEX IF NOT EXISTS idx_fk_sc_purchase_orders_created_by ON public.sc_purchase_orders(created_by);
CREATE INDEX IF NOT EXISTS idx_fk_sc_purchase_orders_approved_by ON public.sc_purchase_orders(approved_by);
CREATE INDEX IF NOT EXISTS idx_fk_sc_stock_movements_actor_user_id ON public.sc_stock_movements(actor_user_id);
CREATE INDEX IF NOT EXISTS idx_fk_sc_goods_receipts_received_by ON public.sc_goods_receipts(received_by);
CREATE INDEX IF NOT EXISTS idx_fk_sc_customer_orders_created_by ON public.sc_customer_orders(created_by);
CREATE INDEX IF NOT EXISTS idx_fk_sc_customer_order_events_actor_user_id ON public.sc_customer_order_events(actor_user_id);
CREATE INDEX IF NOT EXISTS idx_fk_sc_shipments_created_by ON public.sc_shipments(created_by);
COMMIT;
