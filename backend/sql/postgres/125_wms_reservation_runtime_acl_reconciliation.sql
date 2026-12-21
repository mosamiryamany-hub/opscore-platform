-- 125: reconcile effective WMS reservation privileges after the legacy
-- default-ACL grants installed by migrations 059/083. 091 narrowed the
-- table ACL, but this forward migration makes ownership and the complete
-- runtime ACL explicit on already-upgraded installations as well.
BEGIN;

DO $wms_reservation_runtime_acl$
DECLARE
  owner_name text;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'opscore_runtime'
  ) THEN
    RAISE EXCEPTION 'WMS_RESERVATION_RUNTIME_ROLE_MISSING';
  END IF;

  IF pg_catalog.to_regclass('public.sc_stock_reservations') IS NULL THEN
    RAISE EXCEPTION 'WMS_RESERVATION_TABLE_MISSING';
  END IF;

  SELECT pg_catalog.pg_get_userbyid(c.relowner)
    INTO owner_name
    FROM pg_catalog.pg_class c
   WHERE c.oid = 'public.sc_stock_reservations'::regclass;

  -- The table belongs to the migration owner, never the application runtime.
  IF owner_name IS DISTINCT FROM 'neondb_owner' THEN
    ALTER TABLE public.sc_stock_reservations OWNER TO neondb_owner;
  END IF;

  -- Reset every direct ACL bit before granting the exact runtime contract.
  REVOKE ALL PRIVILEGES ON TABLE public.sc_stock_reservations FROM PUBLIC;
  REVOKE ALL PRIVILEGES ON TABLE public.sc_stock_reservations FROM opscore_runtime;
  GRANT SELECT, INSERT, UPDATE ON TABLE public.sc_stock_reservations TO opscore_runtime;

  IF NOT pg_catalog.has_table_privilege('opscore_runtime','public.sc_stock_reservations','SELECT')
     OR NOT pg_catalog.has_table_privilege('opscore_runtime','public.sc_stock_reservations','INSERT')
     OR NOT pg_catalog.has_table_privilege('opscore_runtime','public.sc_stock_reservations','UPDATE')
     OR pg_catalog.has_table_privilege('opscore_runtime','public.sc_stock_reservations','DELETE') THEN
    RAISE EXCEPTION 'WMS_RESERVATION_RUNTIME_PRIVILEGES_INVALID';
  END IF;
END
$wms_reservation_runtime_acl$;

COMMIT;
