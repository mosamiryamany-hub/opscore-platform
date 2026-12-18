-- SQLite parity: reject transition state/event rows whose geofence or subject belongs to another tenant.
CREATE UNIQUE INDEX IF NOT EXISTS uq_geofences_org_id ON geofences(organization_id,id);
CREATE TRIGGER IF NOT EXISTS trg_geofence_transition_states_tenant_insert
BEFORE INSERT ON geofence_transition_states
WHEN NOT EXISTS (SELECT 1 FROM geofences g WHERE g.id=NEW.geofence_id AND g.organization_id=NEW.organization_id)
  OR NOT EXISTS (SELECT 1 FROM memberships m WHERE m.user_id=NEW.subject_id AND m.organization_id=NEW.organization_id)
BEGIN SELECT RAISE(ABORT,'GEOFENCE_TRANSITION_TENANT_MEMBERSHIP_REQUIRED'); END;
CREATE TRIGGER IF NOT EXISTS trg_geofence_transition_states_tenant_update
BEFORE UPDATE OF organization_id,geofence_id,subject_id ON geofence_transition_states
WHEN NOT EXISTS (SELECT 1 FROM geofences g WHERE g.id=NEW.geofence_id AND g.organization_id=NEW.organization_id)
  OR NOT EXISTS (SELECT 1 FROM memberships m WHERE m.user_id=NEW.subject_id AND m.organization_id=NEW.organization_id)
BEGIN SELECT RAISE(ABORT,'GEOFENCE_TRANSITION_TENANT_MEMBERSHIP_REQUIRED'); END;
CREATE TRIGGER IF NOT EXISTS trg_geofence_transition_events_tenant_insert
BEFORE INSERT ON geofence_transition_events
WHEN NOT EXISTS (SELECT 1 FROM geofences g WHERE g.id=NEW.geofence_id AND g.organization_id=NEW.organization_id)
  OR NOT EXISTS (SELECT 1 FROM memberships m WHERE m.user_id=NEW.subject_id AND m.organization_id=NEW.organization_id)
BEGIN SELECT RAISE(ABORT,'GEOFENCE_TRANSITION_TENANT_MEMBERSHIP_REQUIRED'); END;
CREATE TRIGGER IF NOT EXISTS trg_geofence_transition_events_tenant_update
BEFORE UPDATE OF organization_id,geofence_id,subject_id ON geofence_transition_events
WHEN NOT EXISTS (SELECT 1 FROM geofences g WHERE g.id=NEW.geofence_id AND g.organization_id=NEW.organization_id)
  OR NOT EXISTS (SELECT 1 FROM memberships m WHERE m.user_id=NEW.subject_id AND m.organization_id=NEW.organization_id)
BEGIN SELECT RAISE(ABORT,'GEOFENCE_TRANSITION_TENANT_MEMBERSHIP_REQUIRED'); END;
