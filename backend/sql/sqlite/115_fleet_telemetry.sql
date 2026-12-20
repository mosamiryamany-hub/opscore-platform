-- 115: Tenant-bound fleet telemetry devices and append-only GPS events.
CREATE TABLE IF NOT EXISTS sc_fleet_telemetry_devices (
 id TEXT PRIMARY KEY,
 organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
 vehicle_id TEXT NOT NULL,
 device_code TEXT NOT NULL,
 device_type TEXT NOT NULL CHECK(device_type IN ('gps','obd','can','mobile_gateway','other')),
 token_sha256 TEXT NOT NULL CHECK(length(token_sha256)=64),
 status TEXT NOT NULL CHECK(status IN ('active','revoked')),
 registered_by TEXT NOT NULL,
 last_seen_at TEXT,
 created_at TEXT NOT NULL,
 updated_at TEXT NOT NULL,
 UNIQUE(organization_id,id),
 UNIQUE(organization_id,id,vehicle_id),
 UNIQUE(organization_id,device_code),
 FOREIGN KEY(organization_id,vehicle_id) REFERENCES sc_delivery_vehicles(organization_id,id) ON DELETE RESTRICT,
 FOREIGN KEY(registered_by,organization_id) REFERENCES memberships(user_id,organization_id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS idx_sc_fleet_telemetry_devices_vehicle
 ON sc_fleet_telemetry_devices(organization_id,vehicle_id,status);
CREATE TABLE IF NOT EXISTS sc_fleet_telemetry_events (
 id TEXT PRIMARY KEY,
 organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
 device_id TEXT NOT NULL,
 vehicle_id TEXT NOT NULL,
 event_id TEXT NOT NULL,
 observed_at TEXT NOT NULL,
 received_at TEXT NOT NULL,
 latitude REAL NOT NULL CHECK(latitude BETWEEN -90 AND 90),
 longitude REAL NOT NULL CHECK(longitude BETWEEN -180 AND 180),
 accuracy_m REAL NOT NULL CHECK(accuracy_m BETWEEN 0 AND 1000),
 speed_kph REAL CHECK(speed_kph IS NULL OR speed_kph BETWEEN 0 AND 350),
 heading_deg REAL CHECK(heading_deg IS NULL OR heading_deg BETWEEN 0 AND 360),
 source_provenance TEXT NOT NULL CHECK(source_provenance='registered_device_credential'),
 payload_sha256 TEXT NOT NULL CHECK(length(payload_sha256)=64),
 created_at TEXT NOT NULL,
 UNIQUE(organization_id,id),
 UNIQUE(organization_id,event_id),
 FOREIGN KEY(organization_id,device_id,vehicle_id) REFERENCES sc_fleet_telemetry_devices(organization_id,id,vehicle_id) ON DELETE CASCADE,
 FOREIGN KEY(organization_id,vehicle_id) REFERENCES sc_delivery_vehicles(organization_id,id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS idx_sc_fleet_telemetry_events_vehicle_time
 ON sc_fleet_telemetry_events(organization_id,vehicle_id,observed_at DESC);
CREATE INDEX IF NOT EXISTS idx_sc_fleet_telemetry_events_device_time
 ON sc_fleet_telemetry_events(organization_id,device_id,observed_at DESC);

CREATE TRIGGER IF NOT EXISTS trg_sc_fleet_telemetry_events_no_update BEFORE UPDATE ON sc_fleet_telemetry_events BEGIN SELECT RAISE(ABORT,'FLEET_TELEMETRY_EVENT_IMMUTABLE'); END;
