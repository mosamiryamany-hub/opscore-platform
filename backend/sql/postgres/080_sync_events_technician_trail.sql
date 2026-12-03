-- Allow encrypted/offline mobile foreground trail events through the canonical sync boundary.
-- Existing rows are unchanged; this is a constraint-only compatibility migration.
ALTER TABLE sync_events DROP CONSTRAINT IF EXISTS sync_events_operation_check;
ALTER TABLE sync_events ADD CONSTRAINT sync_events_operation_check
  CHECK(operation IN ('status_update','comment','appointment_on_my_way','appointment_checkin','technician_trail','signoff','attachment'));
