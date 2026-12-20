-- 118: Tenant-bound delivery agent, vehicle, shipment assignment and immutable event lifecycle.
BEGIN;
CREATE TABLE public.sc_delivery_agents (
 id text PRIMARY KEY, organization_id text NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
 user_id text NOT NULL, agent_code text NOT NULL, display_name text NOT NULL, phone text,
 status text NOT NULL CHECK(status IN ('active','inactive','suspended')),
 created_by text NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(organization_id,id), UNIQUE(organization_id,user_id), UNIQUE(organization_id,agent_code),
 FOREIGN KEY(user_id,organization_id) REFERENCES public.memberships(user_id,organization_id) ON DELETE CASCADE
);
CREATE INDEX sc_delivery_agents_membership_fk_idx ON public.sc_delivery_agents(user_id,organization_id);
CREATE INDEX sc_delivery_agents_org_status_idx ON public.sc_delivery_agents(organization_id,status);
CREATE TABLE public.sc_delivery_vehicles (
 id text PRIMARY KEY, organization_id text NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
 vehicle_code text NOT NULL, plate_number text NOT NULL,
 vehicle_type text NOT NULL CHECK(vehicle_type IN ('van','truck','motorcycle','car','bicycle','other')),
 max_load_kg numeric(12,3), status text NOT NULL CHECK(status IN ('active','maintenance','inactive')),
 created_by text NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(organization_id,id), UNIQUE(organization_id,vehicle_code), UNIQUE(organization_id,plate_number),
 CHECK(max_load_kg IS NULL OR max_load_kg>0)
);
CREATE INDEX sc_delivery_vehicles_org_status_idx ON public.sc_delivery_vehicles(organization_id,status);
CREATE TABLE public.sc_delivery_assignments (
 id text PRIMARY KEY, organization_id text NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
 shipment_id text NOT NULL, agent_id text NOT NULL, vehicle_id text,
 status text NOT NULL CHECK(status IN ('assigned','accepted','picked_up','in_transit','delivered','failed','returned','cancelled')),
 assigned_by text NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
 accepted_at timestamptz, picked_up_at timestamptz, in_transit_at timestamptz, delivered_at timestamptz, failed_at timestamptz, failure_reason text,
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(), UNIQUE(organization_id,id),
 FOREIGN KEY(organization_id,shipment_id) REFERENCES public.sc_shipments(organization_id,id) ON DELETE CASCADE,
 FOREIGN KEY(organization_id,agent_id) REFERENCES public.sc_delivery_agents(organization_id,id) ON DELETE RESTRICT,
 FOREIGN KEY(organization_id,vehicle_id) REFERENCES public.sc_delivery_vehicles(organization_id,id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS sc_delivery_agents_created_by_idx ON public.sc_delivery_agents(created_by);
CREATE INDEX IF NOT EXISTS sc_delivery_vehicles_created_by_idx ON public.sc_delivery_vehicles(created_by);
CREATE INDEX sc_delivery_assignments_shipment_fk_idx ON public.sc_delivery_assignments(organization_id,shipment_id);
CREATE INDEX sc_delivery_assignments_agent_fk_idx ON public.sc_delivery_assignments(organization_id,agent_id);
CREATE INDEX sc_delivery_assignments_vehicle_fk_idx ON public.sc_delivery_assignments(organization_id,vehicle_id);
CREATE INDEX IF NOT EXISTS sc_delivery_assignments_assigned_by_idx ON public.sc_delivery_assignments(assigned_by);
CREATE INDEX sc_delivery_assignments_agent_status_idx ON public.sc_delivery_assignments(organization_id,agent_id,status);
CREATE UNIQUE INDEX sc_delivery_assignments_one_active_idx ON public.sc_delivery_assignments(organization_id,shipment_id) WHERE status NOT IN ('delivered','returned','cancelled');
CREATE TABLE public.sc_delivery_events (
 id text PRIMARY KEY, organization_id text NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
 assignment_id text NOT NULL, shipment_id text NOT NULL,
 event_type text NOT NULL CHECK(event_type IN ('assigned','accepted','picked_up','in_transit','delivered','failed','returned','cancelled')),
 from_status text, to_status text NOT NULL, actor_user_id text NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
 idempotency_key text NOT NULL, metadata_json jsonb NOT NULL DEFAULT '{}'::jsonb, created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(organization_id,id), UNIQUE(organization_id,idempotency_key),
 FOREIGN KEY(organization_id,assignment_id) REFERENCES public.sc_delivery_assignments(organization_id,id) ON DELETE CASCADE,
 FOREIGN KEY(organization_id,shipment_id) REFERENCES public.sc_shipments(organization_id,id) ON DELETE CASCADE
);
CREATE INDEX sc_delivery_events_assignment_fk_idx ON public.sc_delivery_events(organization_id,assignment_id);
CREATE INDEX sc_delivery_events_shipment_fk_idx ON public.sc_delivery_events(organization_id,shipment_id);
CREATE INDEX sc_delivery_events_timeline_idx ON public.sc_delivery_events(organization_id,assignment_id,created_at,id);
DO $rls$
DECLARE t text;
BEGIN
 FOREACH t IN ARRAY ARRAY['sc_delivery_agents','sc_delivery_vehicles','sc_delivery_assignments','sc_delivery_events'] LOOP
  EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY',t);
  EXECUTE format('CREATE POLICY %I ON public.%I AS PERMISSIVE FOR ALL TO opscore_runtime USING (true) WITH CHECK (true)',t||'_runtime_access',t);
  EXECUTE format('CREATE POLICY %I ON public.%I AS RESTRICTIVE FOR ALL TO opscore_runtime USING (organization_id=public.opscore_current_tenant()) WITH CHECK (organization_id=public.opscore_current_tenant())',t||'_tenant_guard',t);
 END LOOP;
END
$rls$;
CREATE OR REPLACE FUNCTION public.sc_delivery_events_immutable() RETURNS trigger LANGUAGE plpgsql AS $fn$
BEGIN RAISE EXCEPTION 'SC_DELIVERY_EVENT_IMMUTABLE'; END
$fn$;
REVOKE ALL ON FUNCTION public.sc_delivery_events_immutable() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.sc_delivery_events_immutable() TO opscore_runtime;
CREATE TRIGGER sc_delivery_events_no_update_delete BEFORE UPDATE OR DELETE ON public.sc_delivery_events FOR EACH ROW EXECUTE FUNCTION public.sc_delivery_events_immutable();
REVOKE ALL PRIVILEGES ON TABLE public.sc_delivery_agents,public.sc_delivery_vehicles,public.sc_delivery_assignments,public.sc_delivery_events FROM PUBLIC;
GRANT SELECT,INSERT,UPDATE,DELETE ON TABLE public.sc_delivery_agents,public.sc_delivery_vehicles,public.sc_delivery_assignments TO opscore_runtime;
GRANT SELECT,INSERT ON TABLE public.sc_delivery_events TO opscore_runtime;
COMMIT;
