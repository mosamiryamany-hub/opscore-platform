-- SQLite parity for migration 101: durable geofence transition state and events.
CREATE TABLE IF NOT EXISTS geofence_transition_states (
 organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
 geofence_id TEXT NOT NULL REFERENCES geofences(id) ON DELETE CASCADE,
 subject_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 state_json TEXT NOT NULL,
 state_sha256 TEXT NOT NULL CHECK(length(state_sha256)=64 AND state_sha256 NOT GLOB '*[^a-f0-9]*'),
 version INTEGER NOT NULL DEFAULT 1 CHECK(version>0),
 created_at TEXT NOT NULL,
 updated_at TEXT NOT NULL,
 PRIMARY KEY (organization_id,geofence_id,subject_id)
);
CREATE TABLE IF NOT EXISTS geofence_transition_events (
 id TEXT PRIMARY KEY,
 organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
 geofence_id TEXT NOT NULL REFERENCES geofences(id) ON DELETE CASCADE,
 subject_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 source_event_id TEXT NOT NULL,
 event_type TEXT NOT NULL CHECK(event_type IN ('enter','exit','dwell')),
 observed_at TEXT NOT NULL,
 payload_json TEXT NOT NULL,
 payload_sha256 TEXT NOT NULL CHECK(length(payload_sha256)=64 AND payload_sha256 NOT GLOB '*[^a-f0-9]*'),
 created_at TEXT NOT NULL,
 UNIQUE(organization_id,id)
);
CREATE INDEX IF NOT EXISTS idx_geofence_transition_events_org_fence_time ON geofence_transition_events(organization_id,geofence_id,observed_at DESC);
CREATE INDEX IF NOT EXISTS idx_geofence_transition_events_org_subject_time ON geofence_transition_events(organization_id,subject_id,observed_at DESC);
