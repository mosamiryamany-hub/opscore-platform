BEGIN;
DO $preflight$
BEGIN
 IF pg_catalog.to_regprocedure('public.opscore_current_tenant()') IS NULL THEN
  RAISE EXCEPTION 'OPSC_SUPPLY_LEDGER_TENANT_CONTEXT_REQUIRED';
 END IF;
END $preflight$;

-- Serial / lot / expiry / warranty custody records (item-level traceability)
CREATE TABLE IF NOT EXISTS public.sc_item_lots (
 id text PRIMARY KEY,
 organization_id text NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
 item_id text NOT NULL ,
 lot_code text,
 serial_number text,
 expiry_date date,
 warranty_until date,
 supplier_id text ,
 unit_cost numeric(20,6) CHECK(unit_cost IS NULL OR unit_cost>=0),
 currency text,
 metadata_json text NOT NULL DEFAULT '{}',
 created_at timestamptz NOT NULL DEFAULT now(),
 CHECK(lot_code IS NOT NULL OR serial_number IS NOT NULL),
 UNIQUE(organization_id,id),
 FOREIGN KEY (organization_id,item_id) REFERENCES public.sc_items(organization_id, id) ON DELETE RESTRICT,
 FOREIGN KEY (organization_id,supplier_id) REFERENCES public.sc_suppliers(organization_id, id) ON DELETE SET NULL (supplier_id)
);
CREATE INDEX IF NOT EXISTS idx_fk_sc_item_lots_item_id ON public.sc_item_lots(organization_id,item_id);
CREATE INDEX IF NOT EXISTS idx_fk_sc_item_lots_supplier_id ON public.sc_item_lots(organization_id,supplier_id);
CREATE UNIQUE INDEX IF NOT EXISTS uq_sc_item_lots_identity
 ON public.sc_item_lots(organization_id,item_id,COALESCE(lot_code,''),COALESCE(serial_number,''));
CREATE INDEX IF NOT EXISTS idx_sc_item_lots_expiry ON public.sc_item_lots(organization_id,expiry_date);

-- Reservations: the only path allowed to raise sc_stock_balances.reserved
CREATE TABLE IF NOT EXISTS public.sc_stock_reservations (
 id text PRIMARY KEY,
 organization_id text NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
 item_id text NOT NULL ,
 warehouse_id text NOT NULL ,
 bin_id text ,
 lot_id text ,
 quantity numeric(20,6) NOT NULL CHECK(quantity>0),
 status text NOT NULL DEFAULT 'active' CHECK(status IN ('active','released','consumed')),
 reference_type text NOT NULL,
 reference_id text NOT NULL,
 idempotency_key text NOT NULL,
 actor_user_id text NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
 created_at timestamptz NOT NULL DEFAULT now(),
 released_at timestamptz,
 UNIQUE(organization_id,idempotency_key),
 UNIQUE(organization_id,id),
 FOREIGN KEY (organization_id,item_id) REFERENCES public.sc_items(organization_id, id) ON DELETE RESTRICT,
 FOREIGN KEY (organization_id,warehouse_id) REFERENCES public.sc_warehouses(organization_id, id) ON DELETE RESTRICT,
 FOREIGN KEY (organization_id,bin_id) REFERENCES public.sc_bins(organization_id, id) ON DELETE RESTRICT,
 FOREIGN KEY (organization_id,lot_id) REFERENCES public.sc_item_lots(organization_id, id) ON DELETE SET NULL (lot_id)
);
CREATE INDEX IF NOT EXISTS idx_fk_sc_stock_reservations_item_id ON public.sc_stock_reservations(organization_id,item_id);
CREATE INDEX IF NOT EXISTS idx_fk_sc_stock_reservations_warehouse_id ON public.sc_stock_reservations(organization_id,warehouse_id);
CREATE INDEX IF NOT EXISTS idx_fk_sc_stock_reservations_bin_id ON public.sc_stock_reservations(organization_id,bin_id);
CREATE INDEX IF NOT EXISTS idx_fk_sc_stock_reservations_lot_id ON public.sc_stock_reservations(organization_id,lot_id);
CREATE INDEX IF NOT EXISTS idx_sc_reservations_ref
 ON public.sc_stock_reservations(organization_id,reference_type,reference_id,status);

-- Append-only inventory ledger
CREATE TABLE IF NOT EXISTS public.sc_inventory_ledger (
 id text PRIMARY KEY,
 organization_id text NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
 item_id text ,
 warehouse_id text ,
 bin_id text ,
 lot_id text ,
 entry_type text NOT NULL CHECK(entry_type IN ('receipt','issue','adjustment','transfer_in','transfer_out','reservation','release','consumption')),
 quantity_delta numeric(20,6) NOT NULL CHECK(quantity_delta<>0),
 balance_after numeric(20,6) NOT NULL CHECK(balance_after>=0),
 reference_type text,
 reference_id text,
 idempotency_key text NOT NULL,
 actor_user_id text REFERENCES public.users(id) ON DELETE RESTRICT,
 payload_json text NOT NULL DEFAULT '{}',
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(organization_id,idempotency_key,entry_type),
 UNIQUE(organization_id,id),
 FOREIGN KEY (organization_id,item_id) REFERENCES public.sc_items(organization_id, id) ON DELETE RESTRICT,
 FOREIGN KEY (organization_id,warehouse_id) REFERENCES public.sc_warehouses(organization_id, id) ON DELETE RESTRICT,
 FOREIGN KEY (organization_id,bin_id) REFERENCES public.sc_bins(organization_id, id) ON DELETE RESTRICT,
 FOREIGN KEY (organization_id,lot_id) REFERENCES public.sc_item_lots(organization_id, id) ON DELETE SET NULL (lot_id)
);
CREATE INDEX IF NOT EXISTS idx_fk_sc_inventory_ledger_item_id ON public.sc_inventory_ledger(organization_id,item_id);
CREATE INDEX IF NOT EXISTS idx_fk_sc_inventory_ledger_warehouse_id ON public.sc_inventory_ledger(organization_id,warehouse_id);
CREATE INDEX IF NOT EXISTS idx_fk_sc_inventory_ledger_bin_id ON public.sc_inventory_ledger(organization_id,bin_id);
CREATE INDEX IF NOT EXISTS idx_fk_sc_inventory_ledger_lot_id ON public.sc_inventory_ledger(organization_id,lot_id);
CREATE INDEX IF NOT EXISTS idx_sc_ledger_org_time ON public.sc_inventory_ledger(organization_id,created_at);
CREATE INDEX IF NOT EXISTS idx_sc_ledger_item ON public.sc_inventory_ledger(organization_id,item_id,created_at);

DO $rls$
DECLARE t text;
BEGIN
 FOREACH t IN ARRAY ARRAY['sc_item_lots','sc_stock_reservations','sc_inventory_ledger'] LOOP
  EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY',t);
  EXECUTE format('CREATE POLICY opscore_tenant_isolation ON public.%I USING (organization_id::text = public.opscore_current_tenant()) WITH CHECK (organization_id::text = public.opscore_current_tenant())',t);
  EXECUTE format('CREATE POLICY opscore_tenant_boundary_guard ON public.%I AS RESTRICTIVE USING (organization_id::text = public.opscore_current_tenant()) WITH CHECK (organization_id::text = public.opscore_current_tenant())',t);
  EXECUTE format('REVOKE ALL PRIVILEGES ON TABLE public.%I FROM PUBLIC',t);
 END LOOP;
END $rls$;

DO $grants$
BEGIN
 IF EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname='opscore_runtime') THEN
  GRANT SELECT, INSERT ON TABLE public.sc_inventory_ledger TO opscore_runtime;
  REVOKE UPDATE, DELETE ON TABLE public.sc_inventory_ledger FROM opscore_runtime;
  GRANT SELECT, INSERT ON TABLE public.sc_item_lots TO opscore_runtime;
  REVOKE UPDATE, DELETE ON TABLE public.sc_item_lots FROM opscore_runtime;
  GRANT SELECT, INSERT, UPDATE ON TABLE public.sc_stock_reservations TO opscore_runtime;
  REVOKE DELETE ON TABLE public.sc_stock_reservations FROM opscore_runtime;
 END IF;
END $grants$;

-- Ledger immutability: privilege revocation protects the runtime role,
-- while this trigger rejects ordinary UPDATE/DELETE/TRUNCATE statements even
-- when issued by the table owner. A privileged owner can still alter or disable
-- schema objects; this is not a claim of protection against malicious DDL.
CREATE OR REPLACE FUNCTION public.opscore_inventory_ledger_immutable()
RETURNS trigger
LANGUAGE plpgsql
AS $fn$
BEGIN
  -- Permit nested referential actions initiated by parent FK cascades. In
  -- particular, deleting a lot applies ON DELETE SET NULL to ledger.lot_id,
  -- which is a nested UPDATE. Direct UPDATE/DELETE/TRUNCATE statements still
  -- run at trigger depth 1 and remain rejected.
  IF pg_catalog.pg_trigger_depth() > 1 THEN
    IF TG_OP = 'DELETE' THEN
      RETURN OLD;
    ELSIF TG_OP = 'UPDATE' THEN
      RETURN NEW;
    END IF;
  END IF;
  RAISE EXCEPTION 'OPSC_INVENTORY_LEDGER_IMMUTABLE';
END;
$fn$;

CREATE TRIGGER opscore_inventory_ledger_no_mutation
 BEFORE UPDATE OR DELETE OR TRUNCATE ON public.sc_inventory_ledger
 FOR EACH STATEMENT EXECUTE FUNCTION public.opscore_inventory_ledger_immutable();

-- Covering indexes for every foreign key this migration adds to public.users(id):
-- the contract gate fails on a foreign key with no supporting index.
CREATE INDEX IF NOT EXISTS idx_fk_sc_stock_reservations_actor_user_id ON public.sc_stock_reservations(actor_user_id);
CREATE INDEX IF NOT EXISTS idx_fk_sc_inventory_ledger_actor_user_id ON public.sc_inventory_ledger(actor_user_id);
COMMIT;
