'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const src = path.resolve(__dirname, '../src');
const pgMigration = fs.readFileSync(path.resolve(__dirname, '../sql/postgres/097_wms_legacy_parts_mappings.sql'), 'utf8');

const reservationMigration = fs.readFileSync(path.resolve(__dirname, '../sql/postgres/091_supply_chain_ledger_reservations_serials.sql'), 'utf8');
const supplyChainMigration = fs.readFileSync(path.resolve(__dirname, '../sql/postgres/090_supply_chain_customer_marketplace.sql'), 'utf8');
const forwardAclMigration = fs.readFileSync(path.resolve(__dirname, '../sql/postgres/125_restore_inventory_immutable_runtime_acl.sql'), 'utf8');
const sqliteMigration = fs.readFileSync(path.join(src, 'legacy-inventory-migration.js'), 'utf8');
const dbSource = fs.readFileSync(path.join(src, 'db.js'), 'utf8');
const versionSource = fs.readFileSync(path.join(src, 'schema-version.js'), 'utf8');
const { CURRENT_SCHEMA_VERSION } = require('../src/schema-version');

const requiredTables = [
  'legacy_part_wms_item_mappings',
  'legacy_location_wms_warehouse_mappings',
  'work_order_part_wms_reservation_refs',
  'legacy_inventory_quarantine'
];

test('WMS legacy mapping migration is append-only and versioned', () => {
  assert.ok(versionSource.includes('CURRENT_SCHEMA_VERSION = ' + CURRENT_SCHEMA_VERSION));
  assert.match(dbSource, /migrate39/);
  assert.match(dbSource, /migrate39\(db, storedVersion\)/);
  assert.match(sqliteMigration, /function migrate39\(db, storedVersion\)/);
  assert.match(pgMigration, /097: explicit, auditable mappings/);
  for (const table of requiredTables) {
    assert.ok(pgMigration.includes('public.' + table), 'PostgreSQL missing ' + table);
    assert.ok(sqliteMigration.includes(table), 'SQLite missing ' + table);
  }
  assert.doesNotMatch(pgMigration, /DROP TABLE|DELETE FROM public\.(parts|inventory_stock|inventory_ledger|work_order_parts)/i);
  assert.doesNotMatch(sqliteMigration, /DROP TABLE|DELETE FROM (parts|inventory_stock|inventory_ledger|work_order_parts)/i);
});

test('legacy-to-WMS mappings require tenant, sector, site and exact parent relationships', () => {
  assert.match(pgMigration, /FOREIGN KEY\(organization_id,legacy_part_id\)[\s\S]*?REFERENCES public\.parts\(organization_id,id\)/);
  assert.match(pgMigration, /FOREIGN KEY\(organization_id,wms_item_id\)[\s\S]*?REFERENCES public\.sc_items\(organization_id,id\)/);
  assert.match(pgMigration, /FOREIGN KEY\(organization_id,sector_code,site_id\)[\s\S]*?organization_sector_site_assignments/);
  assert.match(pgMigration, /i\.item_type='spare_part'/);
  assert.match(pgMigration, /i\.sector_binding_status='assigned'/);
  assert.match(pgMigration, /LEGACY_LOCATION_WMS_WAREHOUSE_MAPPING_INVALID/);
  assert.match(pgMigration, /WORK_ORDER_PART_WMS_RESERVATION_REFERENCE_INVALID/);
  assert.match(sqliteMigration, /LEGACY_PART_WMS_ITEM_MAPPING_INVALID/);
  assert.match(sqliteMigration, /LEGACY_LOCATION_WMS_WAREHOUSE_MAPPING_INVALID/);
});

test('PostgreSQL mappings are FORCE RLS, tenant scoped and non-deletable', () => {
  assert.match(pgMigration, /ENABLE ROW LEVEL SECURITY/);
  assert.match(pgMigration, /FORCE ROW LEVEL SECURITY/);
  assert.match(pgMigration, /opscore_current_tenant\(\)/);
  assert.match(pgMigration, /opscore_tenant_boundary_guard/);
  assert.match(pgMigration, /opscore_prevent_legacy_inventory_history_delete/);
  assert.match(pgMigration, /REVOKE ALL PRIVILEGES ON TABLE/);
  assert.match(pgMigration, /GRANT SELECT,INSERT,UPDATE/);
});

test('only one active mapping per legacy part and sector/location is allowed', () => {
  assert.match(pgMigration, /uq_legacy_part_wms_item_active[\s\S]*?WHERE status='active'/);
  assert.match(pgMigration, /uq_legacy_location_wms_warehouse_active[\s\S]*?WHERE status='active'/);
  assert.match(sqliteMigration, /uq_legacy_part_wms_item_active[\s\S]*?WHERE status='active'/);
  assert.match(sqliteMigration, /uq_legacy_location_wms_warehouse_active[\s\S]*?WHERE status='active'/);
});

test('PostgreSQL runtime has least-privilege WMS ACLs via forward migration 125', () => {
  assert.ok(forwardAclMigration.includes('REVOKE DELETE ON TABLE public.sc_stock_reservations FROM opscore_runtime'));
  assert.ok(forwardAclMigration.includes('REVOKE UPDATE, DELETE ON TABLE public.sc_item_lots FROM opscore_runtime'));
  for (const table of ['sc_stock_movements','sc_stock_transfers','sc_customer_order_events']) {
    assert.ok(forwardAclMigration.includes('public.' + table), 'forward ACL migration missing ' + table);
  }
  assert.ok(forwardAclMigration.includes('GRANT SELECT, INSERT, UPDATE ON TABLE public.sc_stock_reservations TO opscore_runtime'));
  assert.ok(reservationMigration.includes('CREATE TRIGGER opscore_inventory_ledger_no_mutation'));
  assert.ok(supplyChainMigration.includes('opscore_tenant_boundary_guard'));
});

test('SQLite openDb applies schema 39 and exposes the WMS mapping tables', () => {
  const {openDb} = require('../src/db');
  const db = openDb(':memory:');
  try {
    const version = db.prepare('PRAGMA user_version').get().user_version;
    assert.equal(version, CURRENT_SCHEMA_VERSION);
    const tables = new Set(db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map(row => row.name));
    for (const table of requiredTables) assert.ok(tables.has(table), 'SQLite runtime missing ' + table);
    assert.ok(tables.has('sc_stock_reservations'), 'SQLite WMS reservation parent table missing');
    const fk = db.prepare('PRAGMA foreign_key_check').all();
    assert.deepEqual(fk, [], 'SQLite migration must preserve foreign-key integrity');
  } finally {
    db.close();
  }
});
