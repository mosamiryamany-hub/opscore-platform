-- 109: tenant/customer-scoped portal documents with content integrity metadata.
CREATE TABLE IF NOT EXISTS sc_customer_portal_documents (
 id TEXT PRIMARY KEY,
 organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
 customer_id TEXT NOT NULL,
 file_name TEXT NOT NULL,
 media_type TEXT NOT NULL,
 bytes INTEGER NOT NULL CHECK(bytes>0),
 sha256 TEXT NOT NULL CHECK(length(sha256)=64),
 storage_provider TEXT NOT NULL CHECK(storage_provider IN ('local','postgres')),
 storage_key TEXT NOT NULL,
 idempotency_key TEXT NOT NULL,
 request_sha256 TEXT NOT NULL CHECK(length(request_sha256)=64),
 created_at TEXT NOT NULL,
 content BLOB,
 UNIQUE(organization_id,id),
 UNIQUE(organization_id,customer_id,idempotency_key),
 FOREIGN KEY(organization_id,customer_id) REFERENCES customers(organization_id,id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_sc_customer_portal_documents_customer ON sc_customer_portal_documents(organization_id,customer_id,created_at);
