-- 112: Stripe reconciliation runs are system/provider evidence, not human actions.
CREATE TABLE payment_reconciliation_runs__system_actor (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  provider TEXT NOT NULL CHECK(provider IN ('local','stripe')),
  scope_json TEXT NOT NULL,
  matched_count INTEGER NOT NULL,
  mismatch_count INTEGER NOT NULL,
  unmatched_count INTEGER NOT NULL,
  report_json TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('completed','failed')),
  created_by TEXT REFERENCES users(id) ON DELETE RESTRICT,
  created_at TEXT NOT NULL,
  CHECK(created_by IS NOT NULL OR provider='stripe')
);
INSERT INTO payment_reconciliation_runs__system_actor
  (id,organization_id,provider,scope_json,matched_count,mismatch_count,unmatched_count,report_json,status,created_by,created_at)
SELECT id,organization_id,provider,scope_json,matched_count,mismatch_count,unmatched_count,report_json,status,created_by,created_at
FROM payment_reconciliation_runs;
DROP TABLE payment_reconciliation_runs;
ALTER TABLE payment_reconciliation_runs__system_actor RENAME TO payment_reconciliation_runs;
CREATE INDEX IF NOT EXISTS idx_recon_org_created
  ON payment_reconciliation_runs(organization_id,created_at);
