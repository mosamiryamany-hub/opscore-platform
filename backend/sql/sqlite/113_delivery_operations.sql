-- 113: Tenant-bound delivery agent, vehicle, shipment assignment and immutable event lifecycle.
CREATE TABLE IF NOT EXISTS sc_delivery_agents (
 id TEXT PRIMARY KEY, organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
 user_id TEXT NOT NULL, agent_code TEXT NOT NULL, display_name TEXT NOT NULL, phone TEXT,
 status TEXT NOT NULL CHECK(status IN ('active','inactive','suspended')),
 created_by TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
 UNIQUE(organization_id,id), UNIQUE(organization_id,user_id), UNIQUE(organization_id,agent_code),
 FOREIGN KEY(user_id,organization_id) REFERENCES memberships(user_id,organization_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_sc_delivery_agents_membership_fk ON sc_delivery_agents(user_id,organization_id);
CREATE INDEX IF NOT EXISTS idx_sc_delivery_agents_org_status ON sc_delivery_agents(organization_id,status);
CREATE TABLE IF NOT EXISTS sc_delivery_vehicles (
 id TEXT PRIMARY KEY, organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
 vehicle_code TEXT NOT NULL, plate_number TEXT NOT NULL,
 vehicle_type TEXT NOT NULL CHECK(vehicle_type IN ('van','truck','motorcycle','car','bicycle','other')),
 max_load_kg REAL, status TEXT NOT NULL CHECK(status IN ('active','maintenance','inactive')),
 created_by TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
 UNIQUE(organization_id,id), UNIQUE(organization_id,vehicle_code), UNIQUE(organization_id,plate_number),
 CHECK(max_load_kg IS NULL OR max_load_kg>0)
);
CREATE INDEX IF NOT EXISTS idx_sc_delivery_vehicles_org_status ON sc_delivery_vehicles(organization_id,status);
CREATE TABLE IF NOT EXISTS sc_delivery_assignments (
 id TEXT PRIMARY KEY, organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
 shipment_id TEXT NOT NULL, agent_id TEXT NOT NULL, vehicle_id TEXT,
 status TEXT NOT NULL CHECK(status IN ('assigned','accepted','picked_up','in_transit','delivered','failed','returned','cancelled')),
 assigned_by TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
 accepted_at TEXT, picked_up_at TEXT, in_transit_at TEXT, delivered_at TEXT, failed_at TEXT, failure_reason TEXT,
 created_at TEXT NOT NULL, updated_at TEXT NOT NULL, UNIQUE(organization_id,id),
 FOREIGN KEY(organization_id,shipment_id) REFERENCES sc_shipments(organization_id,id) ON DELETE CASCADE,
 FOREIGN KEY(organization_id,agent_id) REFERENCES sc_delivery_agents(organization_id,id) ON DELETE RESTRICT,
 FOREIGN KEY(organization_id,vehicle_id) REFERENCES sc_delivery_vehicles(organization_id,id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS idx_sc_delivery_assignments_shipment_fk ON sc_delivery_assignments(organization_id,shipment_id);
CREATE INDEX IF NOT EXISTS idx_sc_delivery_assignments_agent_fk ON sc_delivery_assignments(organization_id,agent_id);
CREATE INDEX IF NOT EXISTS idx_sc_delivery_assignments_vehicle_fk ON sc_delivery_assignments(organization_id,vehicle_id);
CREATE INDEX IF NOT EXISTS idx_sc_delivery_assignments_agent_status ON sc_delivery_assignments(organization_id,agent_id,status);
CREATE UNIQUE INDEX IF NOT EXISTS uq_sc_delivery_one_active_assignment ON sc_delivery_assignments(organization_id,shipment_id) WHERE status NOT IN ('delivered','returned','cancelled');
CREATE TABLE IF NOT EXISTS sc_delivery_events (
 id TEXT PRIMARY KEY, organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
 assignment_id TEXT NOT NULL, shipment_id TEXT NOT NULL, event_type TEXT NOT NULL CHECK(event_type IN ('assigned','accepted','picked_up','in_transit','delivered','failed','returned','cancelled')),
 from_status TEXT, to_status TEXT NOT NULL, actor_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
 idempotency_key TEXT NOT NULL, metadata_json TEXT NOT NULL DEFAULT '{}', created_at TEXT NOT NULL,
 UNIQUE(organization_id,id), UNIQUE(organization_id,idempotency_key),
 FOREIGN KEY(organization_id,assignment_id) REFERENCES sc_delivery_assignments(organization_id,id) ON DELETE CASCADE,
 FOREIGN KEY(organization_id,shipment_id) REFERENCES sc_shipments(organization_id,id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_sc_delivery_events_assignment_fk ON sc_delivery_events(organization_id,assignment_id);
CREATE INDEX IF NOT EXISTS idx_sc_delivery_events_shipment_fk ON sc_delivery_events(organization_id,shipment_id);
CREATE INDEX IF NOT EXISTS idx_sc_delivery_events_timeline ON sc_delivery_events(organization_id,assignment_id,created_at,id);
CREATE TRIGGER IF NOT EXISTS trg_sc_delivery_events_no_update BEFORE UPDATE ON sc_delivery_events BEGIN SELECT RAISE(ABORT,'SC_DELIVERY_EVENT_IMMUTABLE'); END;
CREATE TRIGGER IF NOT EXISTS trg_sc_delivery_events_no_delete BEFORE DELETE ON sc_delivery_events BEGIN SELECT RAISE(ABORT,'SC_DELIVERY_EVENT_IMMUTABLE'); END;
