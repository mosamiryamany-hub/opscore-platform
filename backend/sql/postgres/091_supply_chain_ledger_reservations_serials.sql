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
 item_id text NOT NULL REFERENCES public.sc_items(id) ON DELETE RESTRICT,
 lot_code text,
 serial_number text,
 expiry_date date,
 warranty_until date,
 supplier_id text REFERENCES public.sc_suppliers(id) ON DELETE SET NULL,
 unit_cost numeric(20,6) CHECK(unit_cost IS NULL OR unit_cost>=0),
 currency text,
 metadata_json text NOT NULL DEFAULT '{}',
 created_at timestamptz NOT NULL DEFAULT now(),
 CHECK(lot_code IS NOT NULL OR serial_number IS NOT NULL)
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_sc_item_lots_identity
 ON public.sc_item_lots(organization_id,item_id,COALESCE(lot_code,''),COALESCE(serial_number,''));
CREATE INDEX IF NOT EXISTS idx_sc_item_lots_expiry ON public.sc_item_lots(organization_id,expiry_date);

-- Reservations: the only path allowed to raise sc_stock_balances.reserved
CREATE TABLE IF NOT EXISTS public.sc_stock_reservations (
 id text PRIMARY KEY,
 organization_id text NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
 item_id text NOT NULL REFERENCES public.sc_items(id) ON DELETE RESTRICT,
 warehouse_id text NOT NULL REFERENCES public.sc_warehouses(id) ON DELETE RESTRICT,
 bin_id text REFERENCES public.sc_bins(id) ON DELETE RESTRICT,
 lot_id text REFERENCES public.sc_item_lots(id) ON DELETE SET NULL,
 quantity numeric(20,6) NOT NULL CHECK(quantity>0),
 status text NOT NULL DEFAULT 'active' CHECK(status IN ('active','released','consumed')),
 reference_type text NOT NULL,
 reference_id text NOT NULL,
 idempotency_key text NOT NULL,
 actor_user_id text NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
 created_at timestamptz NOT NULL DEFAULT now(),
 released_at timestamptz,
 UNIQUE(organization_id,idempotency_key)
);
CREATE INDEX IF NOT EXISTS idx_sc_reservations_ref
 ON public.sc_stock_reservations(organization_id,reference_type,reference_id,status);

-- Append-only inventory ledger
CREATE TABLE IF NOT EXISTS public.sc_inventory_ledger (
 id text PRIMARY KEY,
 organization_id text NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
 item_id text REFERENCES public.sc_items(id) ON DELETE RESTRICT,
 warehouse_id text REFERENCES public.sc_warehouses(id) ON DELETE RESTRICT,
 bin_id text REFERENCES public.sc_bins(id) ON DELETE RESTRICT,
 lot_id text REFERENCES public.sc_item_lots(id) ON DELETE SET NULL,
 entry_type text NOT NULL CHECK(entry_type IN ('receipt','issue','adjustment','transfer_in','transfer_out','reservation','release','consumption')),
 quantity_delta numeric(20,6) NOT NULL CHECK(quantity_delta<>0),
 balance_after numeric(20,6) NOT NULL CHECK(balance_after>=0),
 reference_type text,
 reference_id text,
 idempotency_key text NOT NULL,
 actor_user_id text REFERENCES public.users(id) ON DELETE RESTRICT,
 payload_json text NOT NULL DEFAULT '{}',
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(organization_id,idempotency_key,entry_type)
);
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
  GRANT SELECT, INSERT, UPDATE ON TABLE public.sc_stock_reservations TO opscore_runtime;
 END IF;
END $grants$;

-- Ledger immutability (measured defect this round): privilege-based immunity
-- (REVOKE UPDATE/DELETE) is lost if any later GRANT re-adds it. The trigger
-- makes the append-only ledger tamper-proof even for the table owner.
CREATE OR REPLACE FUNCTION public.opscore_inventory_ledger_immutable()
RETURNS trigger
LANGUAGE plpgsql
AS $fn$
BEGIN
  RAISE EXCEPTION 'OPSC_INVENTORY_LEDGER_IMMUTABLE';
END;
$fn$;

CREATE TRIGGER opscore_inventory_ledger_no_mutation
 BEFORE UPDATE OR DELETE ON public.sc_inventory_ledger
 FOR EACH STATEMENT EXECUTE FUNCTION public.opscore_inventory_ledger_immutable();

COMMIT;
