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

function migrate36(db, storedVersion) {
  if (storedVersion >= 36) return;
  db.exec(`
    CREATE TRIGGER IF NOT EXISTS trg_sc_warehouses_sector_site_insert
    BEFORE INSERT ON sc_warehouses
    WHEN NEW.site_id IS NOT NULL AND (
      NOT EXISTS (SELECT 1 FROM sites s WHERE s.id=NEW.site_id AND s.organization_id=NEW.organization_id)
      OR NOT EXISTS (SELECT 1 FROM organization_sector_site_assignments a
        WHERE a.organization_id=NEW.organization_id AND a.sector_code=NEW.sector_code
          AND a.site_id=NEW.site_id AND a.status='active')
    )
    BEGIN SELECT RAISE(ABORT,'WAREHOUSE_SECTOR_SITE_TENANT_MISMATCH'); END;

    CREATE TRIGGER IF NOT EXISTS trg_sc_warehouses_sector_site_update
    BEFORE UPDATE OF organization_id,sector_code,site_id ON sc_warehouses
    WHEN NEW.site_id IS NOT NULL AND (
      NOT EXISTS (SELECT 1 FROM sites s WHERE s.id=NEW.site_id AND s.organization_id=NEW.organization_id)
      OR NOT EXISTS (SELECT 1 FROM organization_sector_site_assignments a
        WHERE a.organization_id=NEW.organization_id AND a.sector_code=NEW.sector_code
          AND a.site_id=NEW.site_id AND a.status='active')
    )
    BEGIN SELECT RAISE(ABORT,'WAREHOUSE_SECTOR_SITE_TENANT_MISMATCH'); END;

    CREATE TRIGGER IF NOT EXISTS trg_sc_suppliers_sector_insert
    BEFORE INSERT ON sc_suppliers
    WHEN NEW.sector_code IS NOT NULL AND NOT EXISTS (
      SELECT 1 FROM organization_sector_assignments a
      WHERE a.organization_id=NEW.organization_id AND a.sector_code=NEW.sector_code AND a.status='active'
    )
    BEGIN SELECT RAISE(ABORT,'SUPPLIER_SECTOR_NOT_ASSIGNED'); END;

    CREATE TRIGGER IF NOT EXISTS trg_sc_suppliers_sector_update
    BEFORE UPDATE OF organization_id,sector_code ON sc_suppliers
    WHEN NEW.sector_code IS NOT NULL AND NOT EXISTS (
      SELECT 1 FROM organization_sector_assignments a
      WHERE a.organization_id=NEW.organization_id AND a.sector_code=NEW.sector_code AND a.status='active'
    )
    BEGIN SELECT RAISE(ABORT,'SUPPLIER_SECTOR_NOT_ASSIGNED'); END;

    CREATE TRIGGER IF NOT EXISTS trg_sc_purchase_orders_sector_insert
    BEFORE INSERT ON sc_purchase_orders
    WHEN NEW.sector_code IS NOT NULL AND NOT EXISTS (
      SELECT 1 FROM organization_sector_assignments a
      WHERE a.organization_id=NEW.organization_id AND a.sector_code=NEW.sector_code AND a.status='active'
    )
    BEGIN SELECT RAISE(ABORT,'PURCHASE_ORDER_SECTOR_NOT_ASSIGNED'); END;

    CREATE TRIGGER IF NOT EXISTS trg_sc_purchase_orders_sector_update
    BEFORE UPDATE OF organization_id,sector_code ON sc_purchase_orders
    WHEN NEW.sector_code IS NOT NULL AND NOT EXISTS (
      SELECT 1 FROM organization_sector_assignments a
      WHERE a.organization_id=NEW.organization_id AND a.sector_code=NEW.sector_code AND a.status='active'
    )
    BEGIN SELECT RAISE(ABORT,'PURCHASE_ORDER_SECTOR_NOT_ASSIGNED'); END;

    CREATE TRIGGER IF NOT EXISTS trg_sc_items_sector_binding_insert
    BEFORE INSERT ON sc_items
    WHEN NEW.sector_binding_status='assigned' AND NOT EXISTS (
      SELECT 1 FROM organization_sector_assignments a
      WHERE a.organization_id=NEW.organization_id AND a.sector_code=NEW.sector_code AND a.status='active'
    )
    BEGIN SELECT RAISE(ABORT,'ITEM_SECTOR_NOT_ASSIGNED'); END;

    CREATE TRIGGER IF NOT EXISTS trg_sc_items_sector_binding_update
    BEFORE UPDATE OF organization_id,sector_code,sector_binding_status ON sc_items
    WHEN NEW.sector_binding_status='assigned' AND NOT EXISTS (
      SELECT 1 FROM organization_sector_assignments a
      WHERE a.organization_id=NEW.organization_id AND a.sector_code=NEW.sector_code AND a.status='active'
    )
    BEGIN SELECT RAISE(ABORT,'ITEM_SECTOR_NOT_ASSIGNED'); END;
  `);
}

function migrate37(db, storedVersion) {
  if (storedVersion >= 37) return;
  db.exec(`
    CREATE UNIQUE INDEX IF NOT EXISTS uq_membership_sector_site_grants_org_id
      ON membership_sector_site_grants(organization_id,id);
    CREATE INDEX IF NOT EXISTS idx_organization_sector_assignments_created_by
      ON organization_sector_assignments(created_by);
    CREATE INDEX IF NOT EXISTS idx_organization_sector_site_assignments_created_by
      ON organization_sector_site_assignments(created_by);
    CREATE INDEX IF NOT EXISTS idx_organization_sector_site_assignments_org_site
      ON organization_sector_site_assignments(organization_id,site_id);
    CREATE INDEX IF NOT EXISTS idx_membership_sector_site_grants_granted_by
      ON membership_sector_site_grants(granted_by);
    CREATE INDEX IF NOT EXISTS idx_membership_sector_site_grants_revoked_by
      ON membership_sector_site_grants(revoked_by);
    CREATE INDEX IF NOT EXISTS idx_membership_sector_site_grants_org_sector
      ON membership_sector_site_grants(organization_id,sector_code);
    CREATE INDEX IF NOT EXISTS idx_membership_sector_site_grants_org_sector_site
      ON membership_sector_site_grants(organization_id,sector_code,site_id);
    CREATE INDEX IF NOT EXISTS idx_sc_warehouses_org_site
      ON sc_warehouses(organization_id,site_id);
  `);
}

module.exports = { migrate34, migrate35, migrate36, migrate37 };
