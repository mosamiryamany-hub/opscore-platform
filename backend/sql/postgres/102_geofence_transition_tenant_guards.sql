-- 102: enforce composite tenant ownership for geofence transition state and event rows.
BEGIN;
CREATE UNIQUE INDEX IF NOT EXISTS uq_geofences_org_id ON public.geofences(organization_id,id);
DO $tenant_fk$
BEGIN
 IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_constraint WHERE conrelid='public.geofence_transition_states'::regclass AND conname='geofence_transition_states_tenant_geofence_fkey') THEN
  ALTER TABLE public.geofence_transition_states
   ADD CONSTRAINT geofence_transition_states_tenant_geofence_fkey
   FOREIGN KEY (organization_id,geofence_id) REFERENCES public.geofences(organization_id,id) ON DELETE CASCADE;
 END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_constraint WHERE conrelid='public.geofence_transition_states'::regclass AND conname='geofence_transition_states_tenant_subject_fkey') THEN
  ALTER TABLE public.geofence_transition_states
   ADD CONSTRAINT geofence_transition_states_tenant_subject_fkey
   FOREIGN KEY (subject_id,organization_id) REFERENCES public.memberships(user_id,organization_id) ON DELETE CASCADE;
 END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_constraint WHERE conrelid='public.geofence_transition_events'::regclass AND conname='geofence_transition_events_tenant_geofence_fkey') THEN
  ALTER TABLE public.geofence_transition_events
   ADD CONSTRAINT geofence_transition_events_tenant_geofence_fkey
   FOREIGN KEY (organization_id,geofence_id) REFERENCES public.geofences(organization_id,id) ON DELETE CASCADE;
 END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_constraint WHERE conrelid='public.geofence_transition_events'::regclass AND conname='geofence_transition_events_tenant_subject_fkey') THEN
  ALTER TABLE public.geofence_transition_events
   ADD CONSTRAINT geofence_transition_events_tenant_subject_fkey
   FOREIGN KEY (subject_id,organization_id) REFERENCES public.memberships(user_id,organization_id) ON DELETE CASCADE;
 END IF;
END $tenant_fk$;
COMMIT;
