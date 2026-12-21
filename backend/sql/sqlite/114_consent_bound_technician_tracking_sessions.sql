-- 114: Consent-bound foreground technician tracking sessions (SQLite).
CREATE TABLE IF NOT EXISTS technician_tracking_sessions (
 id TEXT PRIMARY KEY,
 organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
 technician_id TEXT NOT NULL,
 purpose TEXT NOT NULL CHECK(purpose IN ('dispatch','safety','service_execution')),
 consent_version TEXT NOT NULL,
 consented_at TEXT NOT NULL,
 expires_at TEXT NOT NULL,
 status TEXT NOT NULL CHECK(status IN ('active','stopped','expired')),
 stopped_at TEXT,
 stop_reason TEXT,
 created_at TEXT NOT NULL,
 updated_at TEXT NOT NULL,
 UNIQUE(organization_id,id),
 FOREIGN KEY(technician_id,organization_id) REFERENCES memberships(user_id,organization_id) ON DELETE CASCADE,
 CHECK(expires_at > consented_at),
 CHECK((status='active' AND stopped_at IS NULL) OR (status IN ('stopped','expired') AND stopped_at IS NOT NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_technician_tracking_one_active_v58
 ON technician_tracking_sessions(organization_id,technician_id) WHERE status='active';
CREATE INDEX IF NOT EXISTS idx_technician_tracking_tenant_v58
 ON technician_tracking_sessions(organization_id,technician_id,created_at);
CREATE INDEX IF NOT EXISTS idx_technician_tracking_expiry_v58
 ON technician_tracking_sessions(organization_id,status,expires_at);
