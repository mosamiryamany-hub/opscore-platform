-- 101: tenant-scoped WMS cycle counts with maker/checker approval.
CREATE TABLE IF NOT EXISTS sc_cycle_counts (
 id TEXT PRIMARY KEY,
 organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
 count_number TEXT NOT NULL,
 warehouse_id TEXT NOT NULL,
 item_id TEXT NOT NULL,
 status TEXT NOT NULL CHECK(status IN ('draft','submitted','approved','cancelled')),
 note TEXT NOT NULL DEFAULT '',
 created_by TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
 approved_by TEXT REFERENCES users(id) ON DELETE RESTRICT,
 submitted_at TEXT,
 approved_at TEXT,
 created_at TEXT NOT NULL,
 updated_at TEXT NOT NULL,
 UNIQUE(organization_id,id),
 UNIQUE(organization_id,count_number),
 FOREIGN KEY(organization_id,warehouse_id) REFERENCES sc_warehouses(organization_id,id) ON DELETE RESTRICT,
 FOREIGN KEY(organization_id,item_id) REFERENCES sc_items(organization_id,id) ON DELETE RESTRICT
);
CREATE TABLE IF NOT EXISTS sc_cycle_count_lines (
 id TEXT PRIMARY KEY,
 organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
 count_id TEXT NOT NULL,
 item_id TEXT NOT NULL,
 bin_id TEXT,
 expected_quantity REAL NOT NULL CHECK(expected_quantity>=0),
 counted_quantity REAL CHECK(counted_quantity IS NULL OR counted_quantity>=0),
 variance REAL,
 note TEXT NOT NULL DEFAULT '',
 counted_by TEXT REFERENCES users(id) ON DELETE RESTRICT,
 counted_at TEXT,
 UNIQUE(organization_id,id),
 FOREIGN KEY(organization_id,count_id) REFERENCES sc_cycle_counts(organization_id,id) ON DELETE CASCADE,
 FOREIGN KEY(organization_id,item_id) REFERENCES sc_items(organization_id,id) ON DELETE RESTRICT,
 FOREIGN KEY(organization_id,bin_id) REFERENCES sc_bins(organization_id,id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS idx_sc_cycle_counts_warehouse_status ON sc_cycle_counts(organization_id,warehouse_id,status,created_at);
CREATE INDEX IF NOT EXISTS idx_sc_cycle_count_lines_count ON sc_cycle_count_lines(organization_id,count_id);
CREATE INDEX IF NOT EXISTS idx_fk_sc_cycle_counts_item_id ON sc_cycle_counts(organization_id,item_id);
CREATE INDEX IF NOT EXISTS idx_fk_sc_cycle_count_lines_item_id ON sc_cycle_count_lines(organization_id,item_id);
CREATE INDEX IF NOT EXISTS idx_fk_sc_cycle_count_lines_bin_id ON sc_cycle_count_lines(organization_id,bin_id);
