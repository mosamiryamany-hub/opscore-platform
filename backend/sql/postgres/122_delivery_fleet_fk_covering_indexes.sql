-- 122: Covering indexes for delivery/fleet foreign keys (team1 FK index contract).
BEGIN;

CREATE INDEX IF NOT EXISTS sc_delivery_agents_created_by_idx
  ON public.sc_delivery_agents (created_by);
CREATE INDEX IF NOT EXISTS sc_delivery_vehicles_created_by_idx
  ON public.sc_delivery_vehicles (created_by);
CREATE INDEX IF NOT EXISTS sc_delivery_assignments_assigned_by_idx
  ON public.sc_delivery_assignments (assigned_by);
CREATE INDEX IF NOT EXISTS sc_delivery_events_actor_user_id_idx
  ON public.sc_delivery_events (actor_user_id);

CREATE INDEX IF NOT EXISTS sc_fleet_telemetry_devices_registered_by_org_idx
  ON public.sc_fleet_telemetry_devices (organization_id, registered_by);
CREATE INDEX IF NOT EXISTS sc_fleet_telemetry_events_org_device_vehicle_idx
  ON public.sc_fleet_telemetry_events (organization_id, device_id, vehicle_id);

COMMIT;
