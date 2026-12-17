'use strict';

function migrate39(db, storedVersion) {
  if (storedVersion >= 39) return;
  db.exec(`
    CREATE UNIQUE INDEX IF NOT EXISTS uq_parts_org_id
      ON parts(organization_id,id);
    CREATE UNIQUE INDEX IF NOT EXISTS uq_inventory_locations_org_id
      ON inventory_locations(organization_id,id);
    CREATE UNIQUE INDEX IF NOT EXISTS uq_work_order_parts_org_id
      ON work_order_parts(organization_id,id);

    CREATE TABLE IF NOT EXISTS legacy_part_wms_item_mappings (
      id TEXT PRIMARY KEY,
      organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
      legacy_part_id TEXT NOT NULL,
      sector_code TEXT NOT NULL,
      wms_item_id TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','revoked')),
      mapping_reason TEXT NOT NULL CHECK(length(trim(mapping_reason)) >= 3),
      created_by TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
      created_at TEXT NOT NULL,
      revoked_by TEXT REFERENCES users(id) ON DELETE RESTRICT,
      revoked_at TEXT,
      UNIQUE(organization_id,id),
      FOREIGN KEY(organization_id,legacy_part_id)
        REFERENCES parts(organization_id,id) ON DELETE RESTRICT,
      FOREIGN KEY(organization_id,sector_code)
        REFERENCES organization_sector_assignments(organization_id,sector_code) ON DELETE RESTRICT,
      FOREIGN KEY(organization_id,wms_item_id)
        REFERENCES sc_items(organization_id,id) ON DELETE RESTRICT,
      CHECK((status='active' AND revoked_by IS NULL AND revoked_at IS NULL)
        OR (status='revoked' AND revoked_by IS NOT NULL AND revoked_at IS NOT NULL))
    );

    CREATE UNIQUE INDEX IF NOT EXISTS uq_legacy_part_wms_item_active
      ON legacy_part_wms_item_mappings(organization_id,legacy_part_id,sector_code)
      WHERE status='active';
    CREATE INDEX IF NOT EXISTS idx_legacy_part_wms_item_lookup
      ON legacy_part_wms_item_mappings(organization_id,legacy_part_id,sector_code,status);
    CREATE INDEX IF NOT EXISTS idx_legacy_part_wms_item_target
      ON legacy_part_wms_item_mappings(organization_id,wms_item_id);
    CREATE INDEX IF NOT EXISTS idx_legacy_part_wms_item_sector
      ON legacy_part_wms_item_mappings(organization_id,sector_code);
    CREATE INDEX IF NOT EXISTS idx_legacy_part_wms_item_created_by
      ON legacy_part_wms_item_mappings(created_by);
    CREATE INDEX IF NOT EXISTS idx_legacy_part_wms_item_revoked_by
      ON legacy_part_wms_item_mappings(revoked_by);

    CREATE TABLE IF NOT EXISTS legacy_location_wms_warehouse_mappings (
      id TEXT PRIMARY KEY,
      organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
      legacy_location_id TEXT NOT NULL,
      sector_code TEXT NOT NULL,
      site_id TEXT NOT NULL,
      warehouse_id TEXT NOT NULL,
      bin_id TEXT,
      status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','revoked')),
      mapping_reason TEXT NOT NULL CHECK(length(trim(mapping_reason)) >= 3),
      created_by TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
      created_at TEXT NOT NULL,
      revoked_by TEXT REFERENCES users(id) ON DELETE RESTRICT,
      revoked_at TEXT,
      UNIQUE(organization_id,id),
      FOREIGN KEY(organization_id,legacy_location_id)
        REFERENCES inventory_locations(organization_id,id) ON DELETE RESTRICT,
      FOREIGN KEY(organization_id,sector_code,site_id)
        REFERENCES organization_sector_site_assignments(organization_id,sector_code,site_id) ON DELETE RESTRICT,
      FOREIGN KEY(organization_id,warehouse_id)
        REFERENCES sc_warehouses(organization_id,id) ON DELETE RESTRICT,
      FOREIGN KEY(organization_id,bin_id)
        REFERENCES sc_bins(organization_id,id) ON DELETE RESTRICT,
      CHECK((status='active' AND revoked_by IS NULL AND revoked_at IS NULL)
        OR (status='revoked' AND revoked_by IS NOT NULL AND revoked_at IS NOT NULL))
    );

    CREATE UNIQUE INDEX IF NOT EXISTS uq_legacy_location_wms_warehouse_active
      ON legacy_location_wms_warehouse_mappings(organization_id,legacy_location_id)
      WHERE status='active';
    CREATE INDEX IF NOT EXISTS idx_legacy_location_wms_warehouse_lookup
      ON legacy_location_wms_warehouse_mappings(organization_id,legacy_location_id,status);
    CREATE INDEX IF NOT EXISTS idx_legacy_location_wms_warehouse_site
      ON legacy_location_wms_warehouse_mappings(organization_id,sector_code,site_id);
    CREATE INDEX IF NOT EXISTS idx_legacy_location_wms_warehouse_target
      ON legacy_location_wms_warehouse_mappings(organization_id,warehouse_id,bin_id);
    CREATE INDEX IF NOT EXISTS idx_legacy_location_wms_warehouse_bin
      ON legacy_location_wms_warehouse_mappings(organization_id,bin_id);
    CREATE INDEX IF NOT EXISTS idx_legacy_location_wms_warehouse_created_by
      ON legacy_location_wms_warehouse_mappings(created_by);
    CREATE INDEX IF NOT EXISTS idx_legacy_location_wms_warehouse_revoked_by
      ON legacy_location_wms_warehouse_mappings(revoked_by);

    CREATE TABLE IF NOT EXISTS sc_stock_reservations (
      id TEXT PRIMARY KEY,
      organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
      item_id TEXT NOT NULL,
      warehouse_id TEXT NOT NULL,
      bin_id TEXT,
      quantity REAL NOT NULL CHECK(quantity>0),
      status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','released','consumed')),
      reference_type TEXT NOT NULL,
      reference_id TEXT NOT NULL,
      idempotency_key TEXT NOT NULL,
      actor_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
      created_at TEXT NOT NULL,
      released_at TEXT,
      UNIQUE(organization_id,id),
      UNIQUE(organization_id,idempotency_key),
      FOREIGN KEY(organization_id,item_id) REFERENCES sc_items(organization_id,id) ON DELETE RESTRICT,
      FOREIGN KEY(organization_id,warehouse_id) REFERENCES sc_warehouses(organization_id,id) ON DELETE RESTRICT,
      FOREIGN KEY(organization_id,bin_id) REFERENCES sc_bins(organization_id,id) ON DELETE RESTRICT
    );
    CREATE INDEX IF NOT EXISTS idx_sc_stock_reservations_ref
      ON sc_stock_reservations(organization_id,reference_type,reference_id,status);

    CREATE TABLE IF NOT EXISTS work_order_part_wms_reservation_refs (
      id TEXT PRIMARY KEY,
      organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
      work_order_part_id TEXT NOT NULL,
      wms_reservation_id TEXT NOT NULL,
      idempotency_key TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','released','consumed')),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE(organization_id,id),
      UNIQUE(organization_id,idempotency_key),
      UNIQUE(organization_id,wms_reservation_id),
      FOREIGN KEY(organization_id,work_order_part_id)
        REFERENCES work_order_parts(organization_id,id) ON DELETE RESTRICT,
      FOREIGN KEY(organization_id,wms_reservation_id)
        REFERENCES sc_stock_reservations(organization_id,id) ON DELETE RESTRICT
    );

    CREATE UNIQUE INDEX IF NOT EXISTS uq_work_order_part_wms_reservation_active
      ON work_order_part_wms_reservation_refs(organization_id,work_order_part_id)
      WHERE status='active';
    CREATE INDEX IF NOT EXISTS idx_work_order_part_wms_reservation_lookup
      ON work_order_part_wms_reservation_refs(organization_id,work_order_part_id,status);

    CREATE TABLE IF NOT EXISTS legacy_inventory_quarantine (
      id TEXT PRIMARY KEY,
      organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
      entity_type TEXT NOT NULL CHECK(entity_type IN ('part','location','stock','ledger','work_order_part')),
      legacy_record_id TEXT NOT NULL,
      reason_code TEXT NOT NULL,
      detail_sha256 TEXT,
      status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open','reviewed','resolved')),
      created_at TEXT NOT NULL,
      reviewed_by TEXT REFERENCES users(id) ON DELETE RESTRICT,
      reviewed_at TEXT,
      resolution_note TEXT,
      UNIQUE(organization_id,id),
      UNIQUE(organization_id,entity_type,legacy_record_id,reason_code),
      CHECK((status='open' AND reviewed_by IS NULL AND reviewed_at IS NULL)
        OR (status IN ('reviewed','resolved') AND reviewed_by IS NOT NULL AND reviewed_at IS NOT NULL))
    );
    CREATE INDEX IF NOT EXISTS idx_legacy_inventory_quarantine_queue
      ON legacy_inventory_quarantine(organization_id,status,entity_type,created_at);
    CREATE INDEX IF NOT EXISTS idx_legacy_inventory_quarantine_reviewed_by
      ON legacy_inventory_quarantine(reviewed_by);

    CREATE TRIGGER IF NOT EXISTS trg_legacy_part_wms_item_validate_insert
    BEFORE INSERT ON legacy_part_wms_item_mappings
    WHEN NEW.status='active' AND NOT EXISTS (
      SELECT 1 FROM parts p JOIN sc_items i
        ON i.organization_id=NEW.organization_id AND i.id=NEW.wms_item_id
      JOIN organization_sector_assignments a
        ON a.organization_id=NEW.organization_id AND a.sector_code=NEW.sector_code AND a.status='active'
      WHERE p.organization_id=NEW.organization_id AND p.id=NEW.legacy_part_id
        AND i.item_type='spare_part' AND i.sector_code=NEW.sector_code
        AND i.sector_binding_status='assigned'
        AND upper(trim(p.sku))=upper(trim(i.sku))
        AND lower(trim(COALESCE(p.unit,'unit')))=lower(trim(COALESCE(i.unit_code,'unit')))
    )
    BEGIN SELECT RAISE(ABORT,'LEGACY_PART_WMS_ITEM_MAPPING_INVALID'); END;

    CREATE TRIGGER IF NOT EXISTS trg_legacy_part_wms_item_validate_update
    BEFORE UPDATE OF organization_id,legacy_part_id,sector_code,wms_item_id,status
    ON legacy_part_wms_item_mappings
    WHEN NEW.status='active' AND NOT EXISTS (
      SELECT 1 FROM parts p JOIN sc_items i
        ON i.organization_id=NEW.organization_id AND i.id=NEW.wms_item_id
      JOIN organization_sector_assignments a
        ON a.organization_id=NEW.organization_id AND a.sector_code=NEW.sector_code AND a.status='active'
      WHERE p.organization_id=NEW.organization_id AND p.id=NEW.legacy_part_id
        AND i.item_type='spare_part' AND i.sector_code=NEW.sector_code
        AND i.sector_binding_status='assigned'
        AND upper(trim(p.sku))=upper(trim(i.sku))
        AND lower(trim(COALESCE(p.unit,'unit')))=lower(trim(COALESCE(i.unit_code,'unit')))
    )
    BEGIN SELECT RAISE(ABORT,'LEGACY_PART_WMS_ITEM_MAPPING_INVALID'); END;

    CREATE TRIGGER IF NOT EXISTS trg_legacy_location_wms_warehouse_validate_insert
    BEFORE INSERT ON legacy_location_wms_warehouse_mappings
    WHEN NEW.status='active' AND NOT EXISTS (
      SELECT 1 FROM sc_warehouses w
      JOIN organization_sector_site_assignments a
        ON a.organization_id=NEW.organization_id AND a.sector_code=NEW.sector_code
        AND a.site_id=NEW.site_id AND a.status='active'
      WHERE w.organization_id=NEW.organization_id AND w.id=NEW.warehouse_id
        AND w.sector_code=NEW.sector_code AND w.site_id=NEW.site_id
        AND (NEW.bin_id IS NULL OR EXISTS (
          SELECT 1 FROM sc_bins b WHERE b.organization_id=NEW.organization_id
            AND b.id=NEW.bin_id AND b.warehouse_id=NEW.warehouse_id
        ))
    )
    BEGIN SELECT RAISE(ABORT,'LEGACY_LOCATION_WMS_WAREHOUSE_MAPPING_INVALID'); END;

    CREATE TRIGGER IF NOT EXISTS trg_legacy_location_wms_warehouse_validate_update
    BEFORE UPDATE OF organization_id,legacy_location_id,sector_code,site_id,warehouse_id,bin_id,status
    ON legacy_location_wms_warehouse_mappings
    WHEN NEW.status='active' AND NOT EXISTS (
      SELECT 1 FROM sc_warehouses w
      JOIN organization_sector_site_assignments a
        ON a.organization_id=NEW.organization_id AND a.sector_code=NEW.sector_code
        AND a.site_id=NEW.site_id AND a.status='active'
      WHERE w.organization_id=NEW.organization_id AND w.id=NEW.warehouse_id
        AND w.sector_code=NEW.sector_code AND w.site_id=NEW.site_id
        AND (NEW.bin_id IS NULL OR EXISTS (
          SELECT 1 FROM sc_bins b WHERE b.organization_id=NEW.organization_id
            AND b.id=NEW.bin_id AND b.warehouse_id=NEW.warehouse_id
        ))
    )
    BEGIN SELECT RAISE(ABORT,'LEGACY_LOCATION_WMS_WAREHOUSE_MAPPING_INVALID'); END;

    CREATE TRIGGER IF NOT EXISTS trg_work_order_part_wms_reservation_validate_insert
    BEFORE INSERT ON work_order_part_wms_reservation_refs
    WHEN NOT EXISTS (
      SELECT 1
      FROM work_order_parts wp
      JOIN legacy_part_wms_item_mappings pm
        ON pm.organization_id=wp.organization_id AND pm.legacy_part_id=wp.part_id AND pm.status='active'
      JOIN legacy_location_wms_warehouse_mappings lm
        ON lm.organization_id=wp.organization_id AND lm.legacy_location_id=wp.location_id AND lm.status='active'
      JOIN sc_stock_reservations r
        ON r.organization_id=NEW.organization_id AND r.id=NEW.wms_reservation_id
      WHERE wp.organization_id=NEW.organization_id AND wp.id=NEW.work_order_part_id
        AND wp.status='reserved'
        AND r.item_id=pm.wms_item_id AND r.warehouse_id=lm.warehouse_id
        AND COALESCE(r.bin_id,'')=COALESCE(lm.bin_id,'')
        AND r.reference_type='work_order_part' AND r.reference_id=wp.id
        AND r.status=NEW.status AND r.quantity=wp.quantity
    )
    BEGIN SELECT RAISE(ABORT,'WORK_ORDER_PART_WMS_RESERVATION_REFERENCE_INVALID'); END;

    CREATE TRIGGER IF NOT EXISTS trg_work_order_part_wms_reservation_validate_update
    BEFORE UPDATE OF organization_id,work_order_part_id,wms_reservation_id,idempotency_key,status
    ON work_order_part_wms_reservation_refs
    WHEN NOT EXISTS (
      SELECT 1
      FROM work_order_parts wp
      JOIN legacy_part_wms_item_mappings pm
        ON pm.organization_id=wp.organization_id AND pm.legacy_part_id=wp.part_id AND pm.status='active'
      JOIN legacy_location_wms_warehouse_mappings lm
        ON lm.organization_id=wp.organization_id AND lm.legacy_location_id=wp.location_id AND lm.status='active'
      JOIN sc_stock_reservations r
        ON r.organization_id=NEW.organization_id AND r.id=NEW.wms_reservation_id
      WHERE wp.organization_id=NEW.organization_id AND wp.id=NEW.work_order_part_id
        AND wp.status IN ('reserved','consumed','returned')
        AND r.item_id=pm.wms_item_id AND r.warehouse_id=lm.warehouse_id
        AND COALESCE(r.bin_id,'')=COALESCE(lm.bin_id,'')
        AND r.reference_type='work_order_part' AND r.reference_id=wp.id
        AND r.status=NEW.status AND r.quantity=wp.quantity
    )
    BEGIN SELECT RAISE(ABORT,'WORK_ORDER_PART_WMS_RESERVATION_REFERENCE_INVALID'); END;

    CREATE TRIGGER IF NOT EXISTS trg_legacy_part_wms_item_no_delete
    BEFORE DELETE ON legacy_part_wms_item_mappings
    BEGIN SELECT RAISE(ABORT,'LEGACY_INVENTORY_MAPPING_DELETE_FORBIDDEN'); END;
    CREATE TRIGGER IF NOT EXISTS trg_legacy_location_wms_warehouse_no_delete
    BEFORE DELETE ON legacy_location_wms_warehouse_mappings
    BEGIN SELECT RAISE(ABORT,'LEGACY_INVENTORY_MAPPING_DELETE_FORBIDDEN'); END;
    CREATE TRIGGER IF NOT EXISTS trg_work_order_part_wms_reservation_no_delete
    BEFORE DELETE ON work_order_part_wms_reservation_refs
    BEGIN SELECT RAISE(ABORT,'LEGACY_INVENTORY_REFERENCE_DELETE_FORBIDDEN'); END;
    CREATE TRIGGER IF NOT EXISTS trg_legacy_inventory_quarantine_no_delete
    BEFORE DELETE ON legacy_inventory_quarantine
    BEGIN SELECT RAISE(ABORT,'LEGACY_INVENTORY_QUARANTINE_DELETE_FORBIDDEN'); END;
  `);
}

module.exports = { migrate39 };
