function migrate34(db, storedVersion) {
  if (storedVersion >= 34) return;
  db.exec(`
    CREATE UNIQUE INDEX IF NOT EXISTS uq_sites_organization_id_id
      ON sites(organization_id,id);
    CREATE UNIQUE INDEX IF NOT EXISTS uq_memberships_organization_user
      ON memberships(organization_id,user_id);

    CREATE TABLE IF NOT EXISTS organization_sector_assignments (
      id TEXT PRIMARY KEY,
      organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
      sector_code TEXT NOT NULL CHECK(length(sector_code) BETWEEN 2 AND 64 AND sector_code GLOB '[a-z]*' AND sector_code NOT GLOB '*[^a-z0-9_]*'),
      status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','disabled')),
      created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE(organization_id,sector_code),
      UNIQUE(organization_id,sector_code,id)
    );

    CREATE TABLE IF NOT EXISTS organization_sector_site_assignments (
      id TEXT PRIMARY KEY,
      organization_id TEXT NOT NULL,
      sector_code TEXT NOT NULL,
      site_id TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','disabled')),
      created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE(organization_id,sector_code,site_id),
      FOREIGN KEY(organization_id,sector_code)
        REFERENCES organization_sector_assignments(organization_id,sector_code) ON DELETE CASCADE,
      FOREIGN KEY(organization_id,site_id)
        REFERENCES sites(organization_id,id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS membership_sector_site_grants (
      id TEXT PRIMARY KEY,
      organization_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      sector_code TEXT NOT NULL,
      site_id TEXT,
      status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','revoked')),
      granted_by TEXT REFERENCES users(id) ON DELETE SET NULL,
      revoked_by TEXT REFERENCES users(id) ON DELETE SET NULL,
      reason TEXT NOT NULL DEFAULT '',
      granted_at TEXT NOT NULL,
      revoked_at TEXT,
      FOREIGN KEY(organization_id,user_id)
        REFERENCES memberships(organization_id,user_id) ON DELETE CASCADE,
      FOREIGN KEY(organization_id,sector_code)
        REFERENCES organization_sector_assignments(organization_id,sector_code) ON DELETE CASCADE,
      FOREIGN KEY(organization_id,sector_code,site_id)
        REFERENCES organization_sector_site_assignments(organization_id,sector_code,site_id) ON DELETE CASCADE,
      CHECK((status='active' AND revoked_at IS NULL) OR (status='revoked' AND revoked_at IS NOT NULL))
    );

    CREATE UNIQUE INDEX IF NOT EXISTS uq_membership_sector_site_active
      ON membership_sector_site_grants(organization_id,user_id,sector_code,COALESCE(site_id,''))
      WHERE status='active';
    CREATE INDEX IF NOT EXISTS idx_membership_sector_site_grants_lookup
      ON membership_sector_site_grants(organization_id,user_id,sector_code,status,site_id);
    CREATE INDEX IF NOT EXISTS idx_sector_site_assignments_lookup
      ON organization_sector_site_assignments(organization_id,sector_code,status,site_id);
  `);
}

function migrate35(db, storedVersion) {
  if (storedVersion >= 35) return;
  const columns = db.prepare('PRAGMA table_info(sc_warehouses)').all().map(row => row.name);
  if (!columns.includes('site_id')) {
    db.exec('ALTER TABLE sc_warehouses ADD COLUMN site_id TEXT REFERENCES sites(id) ON DELETE RESTRICT');
  }
  const itemColumns = db.prepare('PRAGMA table_info(sc_items)').all().map(row => row.name);
  if (!itemColumns.includes('sector_binding_status')) db.exec("ALTER TABLE sc_items ADD COLUMN sector_binding_status TEXT NOT NULL DEFAULT 'unassigned' CHECK(sector_binding_status IN ('unassigned','assigned'))");
  const supplierColumns = db.prepare('PRAGMA table_info(sc_suppliers)').all().map(row => row.name);
  if (!supplierColumns.includes('sector_code')) db.exec('ALTER TABLE sc_suppliers ADD COLUMN sector_code TEXT');
  const purchaseOrderColumns = db.prepare('PRAGMA table_info(sc_purchase_orders)').all().map(row => row.name);
  if (!purchaseOrderColumns.includes('sector_code')) db.exec('ALTER TABLE sc_purchase_orders ADD COLUMN sector_code TEXT');
  db.exec('CREATE INDEX IF NOT EXISTS idx_sc_warehouses_org_sector_site ON sc_warehouses(organization_id,sector_code,site_id,status)');
  db.exec('CREATE INDEX IF NOT EXISTS idx_sc_suppliers_org_sector ON sc_suppliers(organization_id,sector_code,status)');
  db.exec('CREATE INDEX IF NOT EXISTS idx_sc_purchase_orders_org_sector ON sc_purchase_orders(organization_id,sector_code,status)');
}

module.exports = { migrate34, migrate35 };
