-- 107: customer cancellation requests with owner/admin review.
CREATE TABLE IF NOT EXISTS sc_customer_order_cancellation_requests (
 id TEXT PRIMARY KEY,
 organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
 order_id TEXT NOT NULL,
 customer_id TEXT NOT NULL,
 status TEXT NOT NULL CHECK(status IN ('requested','approved','rejected')),
 reason TEXT NOT NULL,
 decision_reason TEXT,
 idempotency_key TEXT NOT NULL,
 request_sha256 TEXT NOT NULL,
 requested_at TEXT NOT NULL,
 reviewed_by TEXT REFERENCES users(id) ON DELETE SET NULL,
 reviewed_at TEXT,
 created_at TEXT NOT NULL,
 updated_at TEXT NOT NULL,
 UNIQUE(organization_id,id),
 UNIQUE(organization_id,order_id,idempotency_key),
 FOREIGN KEY(organization_id,order_id) REFERENCES sc_customer_orders(organization_id,id) ON DELETE CASCADE,
 FOREIGN KEY(organization_id,customer_id) REFERENCES customers(organization_id,id) ON DELETE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_sc_customer_order_cancel_open ON sc_customer_order_cancellation_requests(organization_id,order_id) WHERE status='requested';
CREATE INDEX IF NOT EXISTS idx_sc_customer_order_cancel_requests_order ON sc_customer_order_cancellation_requests(organization_id,order_id,status,requested_at);
CREATE INDEX IF NOT EXISTS idx_fk_sc_customer_order_cancel_requests_customer ON sc_customer_order_cancellation_requests(organization_id,customer_id);
CREATE INDEX IF NOT EXISTS idx_fk_sc_customer_order_cancel_requests_reviewed_by ON sc_customer_order_cancellation_requests(reviewed_by);
