-- 111: invoice payments may be attributed to a verified provider/system actor.
-- Existing human actor references and all payment/idempotency data are preserved.
CREATE TABLE invoice_payments__system_actor (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  invoice_id TEXT NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  amount REAL NOT NULL CHECK(amount > 0),
  source TEXT NOT NULL CHECK(source IN ('local_manual','stripe')),
  provider_reference TEXT,
  idempotency_key TEXT,
  actor_user_id TEXT REFERENCES users(id) ON DELETE RESTRICT,
  created_at TEXT NOT NULL,
  CHECK(actor_user_id IS NOT NULL OR source='stripe'),
  UNIQUE(organization_id,idempotency_key)
);
INSERT INTO invoice_payments__system_actor
  (id,organization_id,invoice_id,amount,source,provider_reference,idempotency_key,actor_user_id,created_at)
SELECT id,organization_id,invoice_id,amount,source,provider_reference,idempotency_key,actor_user_id,created_at
FROM invoice_payments;
DROP TABLE invoice_payments;
ALTER TABLE invoice_payments__system_actor RENAME TO invoice_payments;
CREATE INDEX IF NOT EXISTS idx_invoice_payments_org_invoice
  ON invoice_payments(organization_id,invoice_id,created_at);
