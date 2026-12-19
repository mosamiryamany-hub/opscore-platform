-- 101: durable, tenant-isolated geofence transition state and immutable event history.
BEGIN;
CREATE TABLE IF NOT EXISTS public.geofence_transition_states (
 organization_id text NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
 geofence_id text NOT NULL REFERENCES public.geofences(id) ON DELETE CASCADE,
 subject_id text NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
 state_json text NOT NULL,
 state_sha256 text NOT NULL CHECK (state_sha256 ~ '^[a-f0-9]{64}$'),
 version bigint NOT NULL DEFAULT 1 CHECK (version > 0),
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY (organization_id,geofence_id,subject_id)
);
CREATE TABLE IF NOT EXISTS public.geofence_transition_events (
 id text PRIMARY KEY,
 organization_id text NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
 geofence_id text NOT NULL REFERENCES public.geofences(id) ON DELETE CASCADE,
 subject_id text NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
 source_event_id text NOT NULL,
 event_type text NOT NULL CHECK (event_type IN ('enter','exit','dwell')),
 observed_at timestamptz NOT NULL,
 payload_json text NOT NULL,
 payload_sha256 text NOT NULL CHECK (payload_sha256 ~ '^[a-f0-9]{64}$'),
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (organization_id,id)
);
CREATE INDEX IF NOT EXISTS idx_geofence_transition_events_org_fence_time ON public.geofence_transition_events(organization_id,geofence_id,observed_at DESC);
CREATE INDEX IF NOT EXISTS idx_geofence_transition_events_org_subject_time ON public.geofence_transition_events(organization_id,subject_id,observed_at DESC);
DO $rls$
DECLARE t text;
BEGIN
 FOREACH t IN ARRAY ARRAY['geofence_transition_states','geofence_transition_events'] LOOP
  EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY',t);
  EXECUTE format('CREATE POLICY opscore_tenant_isolation ON public.%I USING (organization_id::text = public.opscore_current_tenant()) WITH CHECK (organization_id::text = public.opscore_current_tenant())',t);
  EXECUTE format('CREATE POLICY opscore_tenant_boundary_guard ON public.%I AS RESTRICTIVE USING (organization_id::text = public.opscore_current_tenant()) WITH CHECK (organization_id::text = public.opscore_current_tenant())',t);
  EXECUTE format('REVOKE ALL PRIVILEGES ON TABLE public.%I FROM PUBLIC',t);
 END LOOP;
 IF EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname='opscore_runtime') THEN
  -- Clear inherited/default table grants before applying the explicit least-privilege allow-list.
  EXECUTE 'REVOKE ALL PRIVILEGES ON TABLE public.geofence_transition_states FROM opscore_runtime';
  EXECUTE 'REVOKE ALL PRIVILEGES ON TABLE public.geofence_transition_events FROM opscore_runtime';
  EXECUTE 'GRANT SELECT,INSERT,UPDATE ON public.geofence_transition_states TO opscore_runtime';
  -- Event history is append-only: runtime may read and append, never mutate or delete.
  EXECUTE 'GRANT SELECT,INSERT ON public.geofence_transition_events TO opscore_runtime';
 END IF;
END $rls$;
COMMIT;
