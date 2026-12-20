-- 104: make customer portal order submission idempotent.
ALTER TABLE sc_customer_orders ADD COLUMN portal_idempotency_key TEXT;
ALTER TABLE sc_customer_orders ADD COLUMN portal_request_sha256 TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS uq_sc_customer_orders_portal_idem
 ON sc_customer_orders(organization_id,customer_id,portal_idempotency_key)
 WHERE portal_idempotency_key IS NOT NULL;
