-- SQLite has no row-level security. Parity placeholder: tenant scoping is enforced in the
-- service layer and by tenant-composite unique keys; this file keeps numbering contiguous.
CREATE INDEX IF NOT EXISTS idx_sc_ledger_item_time ON sc_inventory_ledger(organization_id,item_id,created_at);
