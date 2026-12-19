-- 105: tenant-scoped packages and packed order-line quantities.
CREATE TABLE IF NOT EXISTS sc_customer_order_packages (
 id TEXT PRIMARY KEY,
 organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
 order_id TEXT NOT NULL,
 package_number TEXT NOT NULL,
 weight_kg REAL NOT NULL DEFAULT 0 CHECK(weight_kg>=0),
 dimensions_json TEXT NOT NULL DEFAULT '{}',
 created_by TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
 created_at TEXT NOT NULL,
 UNIQUE(organization_id,id),
 UNIQUE(organization_id,order_id,package_number),
 FOREIGN KEY(organization_id,order_id) REFERENCES sc_customer_orders(organization_id,id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS sc_customer_order_package_lines (
 id TEXT PRIMARY KEY,
 organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
 package_id TEXT NOT NULL,
 order_id TEXT NOT NULL,
 order_line_id TEXT NOT NULL,
 item_id TEXT NOT NULL,
 quantity REAL NOT NULL CHECK(quantity>0),
 created_at TEXT NOT NULL,
 UNIQUE(organization_id,id),
 FOREIGN KEY(organization_id,package_id) REFERENCES sc_customer_order_packages(organization_id,id) ON DELETE CASCADE,
 FOREIGN KEY(organization_id,order_id) REFERENCES sc_customer_orders(organization_id,id) ON DELETE CASCADE,
 FOREIGN KEY(organization_id,order_line_id) REFERENCES sc_customer_order_lines(organization_id,id) ON DELETE RESTRICT,
 FOREIGN KEY(organization_id,item_id) REFERENCES sc_items(organization_id,id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS idx_sc_customer_order_packages_order ON sc_customer_order_packages(organization_id,order_id,created_at);
CREATE INDEX IF NOT EXISTS idx_sc_customer_order_package_lines_package ON sc_customer_order_package_lines(organization_id,package_id);
CREATE INDEX IF NOT EXISTS idx_fk_sc_customer_order_package_lines_order ON sc_customer_order_package_lines(organization_id,order_id);
CREATE INDEX IF NOT EXISTS idx_fk_sc_customer_order_package_lines_line ON sc_customer_order_package_lines(organization_id,order_line_id);
CREATE INDEX IF NOT EXISTS idx_fk_sc_customer_order_package_lines_item ON sc_customer_order_package_lines(organization_id,item_id);
