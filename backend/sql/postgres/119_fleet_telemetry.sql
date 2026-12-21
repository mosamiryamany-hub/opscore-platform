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
CREATE INDEX IF NOT EXISTS sc_fleet_telemetry_devices_registered_by_org_idx ON public.sc_fleet_telemetry_devices(registered_by, organization_id);
CREATE INDEX IF NOT EXISTS sc_fleet_telemetry_events_org_device_vehicle_idx ON public.sc_fleet_telemetry_events(organization_id, device_id, vehicle_id);
ALTER TABLE public.sc_fleet_telemetry_devices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sc_fleet_telemetry_devices FORCE ROW LEVEL SECURITY;
ALTER TABLE public.sc_fleet_telemetry_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sc_fleet_telemetry_events FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS sc_fleet_telemetry_devices_runtime_access ON public.sc_fleet_telemetry_devices;
CREATE POLICY sc_fleet_telemetry_devices_runtime_access ON public.sc_fleet_telemetry_devices
 AS PERMISSIVE FOR ALL TO opscore_runtime USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS sc_fleet_telemetry_devices_tenant_guard ON public.sc_fleet_telemetry_devices;
CREATE POLICY sc_fleet_telemetry_devices_tenant_guard ON public.sc_fleet_telemetry_devices
 AS RESTRICTIVE FOR ALL TO opscore_runtime
 USING (organization_id=public.opscore_current_tenant())
 WITH CHECK (organization_id=public.opscore_current_tenant());
DROP POLICY IF EXISTS sc_fleet_telemetry_events_runtime_access ON public.sc_fleet_telemetry_events;
CREATE POLICY sc_fleet_telemetry_events_runtime_access ON public.sc_fleet_telemetry_events
 AS PERMISSIVE FOR ALL TO opscore_runtime USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS sc_fleet_telemetry_events_tenant_guard ON public.sc_fleet_telemetry_events;
CREATE POLICY sc_fleet_telemetry_events_tenant_guard ON public.sc_fleet_telemetry_events
 AS RESTRICTIVE FOR ALL TO opscore_runtime
 USING (organization_id=public.opscore_current_tenant())
 WITH CHECK (organization_id=public.opscore_current_tenant());
REVOKE ALL PRIVILEGES ON TABLE public.sc_fleet_telemetry_devices,public.sc_fleet_telemetry_events FROM PUBLIC;
GRANT SELECT,INSERT,UPDATE ON public.sc_fleet_telemetry_devices TO opscore_runtime;
GRANT SELECT,INSERT,DELETE ON public.sc_fleet_telemetry_events TO opscore_runtime;
DO $verify$
DECLARE device_rls boolean; device_force boolean; device_policies integer; event_rls boolean; event_force boolean; event_policies integer;
BEGIN
 SELECT relrowsecurity,relforcerowsecurity INTO device_rls,device_force FROM pg_catalog.pg_class WHERE oid='public.sc_fleet_telemetry_devices'::regclass;
 SELECT count(*)::integer INTO device_policies FROM pg_catalog.pg_policies WHERE schemaname='public' AND tablename='sc_fleet_telemetry_devices';
 SELECT relrowsecurity,relforcerowsecurity INTO event_rls,event_force FROM pg_catalog.pg_class WHERE oid='public.sc_fleet_telemetry_events'::regclass;
 SELECT count(*)::integer INTO event_policies FROM pg_catalog.pg_policies WHERE schemaname='public' AND tablename='sc_fleet_telemetry_events';
 IF device_rls IS DISTINCT FROM true OR device_force IS DISTINCT FROM true OR device_policies<>2
   OR event_rls IS DISTINCT FROM true OR event_force IS DISTINCT FROM true OR event_policies<>2 THEN
   RAISE EXCEPTION 'FLEET_TELEMETRY_RLS_VERIFY_FAILED';
 END IF;
END
$verify$;
COMMIT;
