-- 087_technician_location_trail_fk_covering_indexes.sql
-- Closes the last two foreign keys that migration 085 could not cover (item 41).
-- Measured on the production primary on 2026-12-11 after 085 was applied:
-- FK_TOTAL=304, FK_WITHOUT_COVERING_INDEX=2, both composite tenant FKs on
-- public.technician_location_trail:
--   technician_location_trail_appointment_tenant_fk (appointment_id, organization_id)
--   technician_location_trail_work_order_tenant_fk  (work_order_id, organization_id)
-- Additive and idempotent: no data change, no constraint change.
BEGIN;

CREATE INDEX IF NOT EXISTS ix_technician_location_trail_2
  ON public.technician_location_trail (appointment_id, organization_id);

CREATE INDEX IF NOT EXISTS ix_technician_location_trail_3
  ON public.technician_location_trail (work_order_id, organization_id);

COMMIT;
