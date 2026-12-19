-- 104: remove redundant single-column tenant references and cover the remaining composite FKs.
-- The tenant-composite constraints introduced in 102 are authoritative. Keeping the
-- legacy geofence_id/user_id FKs creates cross-tenant reference paths and forces
-- unindexed single-column FK checks. This forward-only repair preserves all rows.
BEGIN;

ALTER TABLE public.geofence_transition_states
  DROP CONSTRAINT IF EXISTS geofence_transition_states_geofence_id_fkey,
  DROP CONSTRAINT IF EXISTS geofence_transition_states_subject_id_fkey;
ALTER TABLE public.geofence_transition_events
  DROP CONSTRAINT IF EXISTS geofence_transition_events_geofence_id_fkey,
  DROP CONSTRAINT IF EXISTS geofence_transition_events_subject_id_fkey;

-- Recreate the canonical composite constraints deterministically. These point
-- to the tenant-scoped geofence and membership identities, not global IDs.
ALTER TABLE public.geofence_transition_states
  DROP CONSTRAINT IF EXISTS geofence_transition_states_tenant_geofence_fkey,
  DROP CONSTRAINT IF EXISTS geofence_transition_states_tenant_subject_fkey;
ALTER TABLE public.geofence_transition_events
  DROP CONSTRAINT IF EXISTS geofence_transition_events_tenant_geofence_fkey,
  DROP CONSTRAINT IF EXISTS geofence_transition_events_tenant_subject_fkey;

ALTER TABLE public.geofence_transition_states
  ADD CONSTRAINT geofence_transition_states_tenant_geofence_fkey
    FOREIGN KEY (organization_id, geofence_id)
    REFERENCES public.geofences(organization_id, id) ON DELETE CASCADE,
  ADD CONSTRAINT geofence_transition_states_tenant_subject_fkey
    FOREIGN KEY (subject_id, organization_id)
    REFERENCES public.memberships(user_id, organization_id) ON DELETE CASCADE;

ALTER TABLE public.geofence_transition_events
  ADD CONSTRAINT geofence_transition_events_tenant_geofence_fkey
    FOREIGN KEY (organization_id, geofence_id)
    REFERENCES public.geofences(organization_id, id) ON DELETE CASCADE,
  ADD CONSTRAINT geofence_transition_events_tenant_subject_fkey
    FOREIGN KEY (subject_id, organization_id)
    REFERENCES public.memberships(user_id, organization_id) ON DELETE CASCADE;

-- The geofence composite FK is covered by the state PK and event time index.
-- Membership FKs use (subject_id, organization_id), so add that exact prefix.
CREATE INDEX IF NOT EXISTS idx_geofence_transition_states_subject_org
  ON public.geofence_transition_states(subject_id, organization_id);
CREATE INDEX IF NOT EXISTS idx_geofence_transition_events_subject_org
  ON public.geofence_transition_events(subject_id, organization_id);

COMMIT;
