-- 119: Tenant-bound fleet telemetry devices and append-only GPS events.
BEGIN;
CREATE TABLE IF NOT EXISTS public.sc_fleet_telemetry_devices (
 id text PRIMARY KEY,
 organization_id text NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
 vehicle_id text NOT NULL,
 device_code text NOT NULL,
 device_type text NOT NULL CHECK(device_type IN ('gps','obd','can','mobile_gateway','other')),
 token_sha256 text NOT NULL CHECK(length(token_sha256)=64),
 status text NOT NULL CHECK(status IN ('active','revoked')),
 registered_by text NOT NULL,
 last_seen_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(organization_id,id),
 UNIQUE(organization_id,id,vehicle_id),
 UNIQUE(organization_id,device_code),
 FOREIGN KEY(organization_id,vehicle_id) REFERENCES public.sc_delivery_vehicles(organization_id,id) ON DELETE RESTRICT,
 FOREIGN KEY(registered_by,organization_id) REFERENCES public.memberships(user_id,organization_id) ON DELETE RESTRICT
);
CREATE TABLE IF NOT EXISTS public.sc_fleet_telemetry_events (
 id text PRIMARY KEY,
 organization_id text NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
 device_id text NOT NULL,
 vehicle_id text NOT NULL,
 event_id text NOT NULL,
 observed_at timestamptz NOT NULL,
 received_at timestamptz NOT NULL DEFAULT now(),
 latitude double precision NOT NULL CHECK(latitude BETWEEN -90 AND 90),
 longitude double precision NOT NULL CHECK(longitude BETWEEN -180 AND 180),
 accuracy_m double precision NOT NULL CHECK(accuracy_m BETWEEN 0 AND 1000),
 speed_kph double precision CHECK(speed_kph IS NULL OR speed_kph BETWEEN 0 AND 350),
 heading_deg double precision CHECK(heading_deg IS NULL OR heading_deg BETWEEN 0 AND 360),
 source_provenance text NOT NULL CHECK(source_provenance='registered_device_credential'),
 payload_sha256 text NOT NULL CHECK(length(payload_sha256)=64),
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(organization_id,id),
 UNIQUE(organization_id,event_id),
 FOREIGN KEY(organization_id,device_id,vehicle_id) REFERENCES public.sc_fleet_telemetry_devices(organization_id,id,vehicle_id) ON DELETE CASCADE,
 FOREIGN KEY(organization_id,vehicle_id) REFERENCES public.sc_delivery_vehicles(organization_id,id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS idx_sc_fleet_telemetry_devices_vehicle
 ON public.sc_fleet_telemetry_devices(organization_id,vehicle_id,status);
CREATE INDEX IF NOT EXISTS idx_sc_fleet_telemetry_events_vehicle_time
 ON public.sc_fleet_telemetry_events(organization_id,vehicle_id,observed_at DESC);
CREATE INDEX IF NOT EXISTS idx_sc_fleet_telemetry_events_device_time
 ON public.sc_fleet_telemetry_events(organization_id,device_id,observed_at DESC);
ALTER TABLE public.sc_fleet_telemetry_devices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sc_fleet_telemetry_devices FORCE ROW LEVEL SECURITY;
ALTER TABLE public.sc_fleet_telemetry_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sc_fleet_telemetry_events FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS sc_fleet_telemetry_devices_tenant ON public.sc_fleet_telemetry_devices;
CREATE POLICY sc_fleet_telemetry_devices_tenant ON public.sc_fleet_telemetry_devices
 USING (organization_id=public.opscore_current_tenant())
 WITH CHECK (organization_id=public.opscore_current_tenant());
DROP POLICY IF EXISTS sc_fleet_telemetry_events_tenant ON public.sc_fleet_telemetry_events;
CREATE POLICY sc_fleet_telemetry_events_tenant ON public.sc_fleet_telemetry_events
 USING (organization_id=public.opscore_current_tenant())
 WITH CHECK (organization_id=public.opscore_current_tenant());
GRANT SELECT,INSERT,UPDATE ON public.sc_fleet_telemetry_devices TO opscore_runtime;
GRANT SELECT,INSERT ON public.sc_fleet_telemetry_events TO opscore_runtime;
COMMIT;
