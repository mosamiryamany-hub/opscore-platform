-- 125: Restore least-privilege runtime ACLs for immutable commerce and inventory evidence.
BEGIN;

DO $runtime_acl$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'opscore_runtime') THEN
    REVOKE UPDATE, DELETE ON TABLE
      public.sc_stock_movements,
      public.sc_stock_transfers,
      public.sc_customer_order_events
      FROM opscore_runtime;
    GRANT SELECT, INSERT ON TABLE
      public.sc_stock_movements,
      public.sc_stock_transfers,
      public.sc_customer_order_events
      TO opscore_runtime;

    REVOKE UPDATE, DELETE ON TABLE public.sc_item_lots FROM opscore_runtime;
    GRANT SELECT, INSERT ON TABLE public.sc_item_lots TO opscore_runtime;

    REVOKE DELETE ON TABLE public.sc_stock_reservations FROM opscore_runtime;
    GRANT SELECT, INSERT, UPDATE ON TABLE public.sc_stock_reservations TO opscore_runtime;
  END IF;
END
$runtime_acl$;

COMMIT;
