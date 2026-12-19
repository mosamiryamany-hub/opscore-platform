-- 102: tenant-scoped customer support cases and durable conversations.
CREATE UNIQUE INDEX IF NOT EXISTS uq_customers_org_id ON customers(organization_id,id);
CREATE UNIQUE INDEX IF NOT EXISTS uq_sites_org_id ON sites(organization_id,id);
CREATE UNIQUE INDEX IF NOT EXISTS uq_work_orders_org_id ON work_orders(organization_id,id);
CREATE TABLE IF NOT EXISTS sc_customer_cases (
 id TEXT PRIMARY KEY,
 organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
 case_number TEXT NOT NULL,
 customer_id TEXT NOT NULL,
 site_id TEXT,
 work_order_id TEXT,
 subject TEXT NOT NULL,
 category TEXT NOT NULL DEFAULT 'general',
 priority TEXT NOT NULL CHECK(priority IN ('low','normal','high','urgent')),
 status TEXT NOT NULL CHECK(status IN ('open','awaiting_customer','resolved','closed')),
 description TEXT NOT NULL,
 idempotency_key TEXT NOT NULL,
 request_sha256 TEXT NOT NULL,
 created_by_user_id TEXT REFERENCES users(id) ON DELETE RESTRICT,
 assigned_to TEXT REFERENCES users(id) ON DELETE SET NULL,
 resolved_at TEXT,
 closed_at TEXT,
 created_at TEXT NOT NULL,
 updated_at TEXT NOT NULL,
 UNIQUE(organization_id,id),
 UNIQUE(organization_id,case_number),
 UNIQUE(organization_id,customer_id,idempotency_key),
 UNIQUE(organization_id,id,customer_id),
 FOREIGN KEY(organization_id,customer_id) REFERENCES customers(organization_id,id) ON DELETE CASCADE,
 FOREIGN KEY(organization_id,site_id) REFERENCES sites(organization_id,id) ON DELETE RESTRICT,
 FOREIGN KEY(organization_id,work_order_id) REFERENCES work_orders(organization_id,id) ON DELETE RESTRICT
);
CREATE TABLE IF NOT EXISTS sc_customer_case_messages (
 id TEXT PRIMARY KEY,
 organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
 case_id TEXT NOT NULL,
 customer_id TEXT NOT NULL,
 sender_type TEXT NOT NULL CHECK(sender_type IN ('customer','staff','system')),
 sender_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
 body TEXT NOT NULL,
 idempotency_key TEXT NOT NULL,
 payload_sha256 TEXT NOT NULL,
 created_at TEXT NOT NULL,
 UNIQUE(organization_id,id),
 UNIQUE(organization_id,case_id,idempotency_key),
 FOREIGN KEY(organization_id,case_id,customer_id) REFERENCES sc_customer_cases(organization_id,id,customer_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_sc_customer_cases_status_updated ON sc_customer_cases(organization_id,status,updated_at);
CREATE INDEX IF NOT EXISTS idx_sc_customer_cases_customer ON sc_customer_cases(organization_id,customer_id,updated_at);
CREATE INDEX IF NOT EXISTS idx_sc_customer_case_messages_case ON sc_customer_case_messages(organization_id,case_id,created_at);
CREATE UNIQUE INDEX IF NOT EXISTS uq_sc_customer_case_messages_customer_idem ON sc_customer_case_messages(organization_id,customer_id,idempotency_key);

CREATE INDEX IF NOT EXISTS idx_fk_sc_customer_case_messages_case_customer ON sc_customer_case_messages(organization_id,case_id,customer_id);

CREATE INDEX IF NOT EXISTS idx_fk_sc_customer_cases_customer_ref ON sc_customer_cases(customer_id);
CREATE INDEX IF NOT EXISTS idx_fk_sc_customer_cases_site_ref ON sc_customer_cases(site_id);
CREATE INDEX IF NOT EXISTS idx_fk_sc_customer_cases_work_order_ref ON sc_customer_cases(work_order_id);
