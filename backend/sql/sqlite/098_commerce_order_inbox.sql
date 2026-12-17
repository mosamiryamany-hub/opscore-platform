-- 098 (SQLite parity): idempotent inbox for the commerce.order.submitted.v1
-- consumer. SQLite has no row-level security; tenant scoping is enforced by the
-- service layer plus the composite UNIQUE keys below.
CREATE TABLE IF NOT EXISTS integration_inbox (
 id TEXT PRIMARY KEY,
 organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
 consumer TEXT NOT NULL,
 event_id TEXT NOT NULL,
 event_type TEXT NOT NULL,
 aggregate_type TEXT NOT NULL,
 aggregate_id TEXT NOT NULL,
 dedupe_key TEXT NOT NULL,
 payload_sha256 TEXT NOT NULL,
 payload_json TEXT NOT NULL,
 status TEXT NOT NULL CHECK (status IN ('processed','failed','dead_letter')),
 attempts INTEGER NOT NULL DEFAULT 1 CHECK (attempts >= 0),
 last_error TEXT,
 replay_count INTEGER NOT NULL DEFAULT 0 CHECK (replay_count >= 0),
 first_received_at TEXT NOT NULL,
 last_attempt_at TEXT NOT NULL,
 processed_at TEXT,
 UNIQUE (organization_id, consumer, dedupe_key),
 UNIQUE (organization_id, id)
);
CREATE INDEX IF NOT EXISTS idx_integration_inbox_org_status ON integration_inbox(organization_id, status, last_attempt_at);
CREATE INDEX IF NOT EXISTS idx_integration_inbox_org_aggregate ON integration_inbox(organization_id, aggregate_type, aggregate_id);
