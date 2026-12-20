'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { openDb } = require('../src/db');
const { CURRENT_SCHEMA_VERSION } = require('../src/schema-version');

test('schema 37 authorization persists through all current forward migrations with tenant grants and explicit WMS bindings', t => {
  const db = openDb(':memory:');
  t.after(() => db.close());

  assert.equal(CURRENT_SCHEMA_VERSION, 59);
  assert.equal(Number(db.prepare('PRAGMA user_version').get().user_version), CURRENT_SCHEMA_VERSION);
  for (const table of [
    'organization_sector_assignments',
    'organization_sector_site_assignments',
    'membership_sector_site_grants'
  ]) {
    assert.ok(db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(table), table);
  }
  const warehouseColumns = db.prepare('PRAGMA table_info(sc_warehouses)').all().map(row => row.name);
  const itemColumns = db.prepare('PRAGMA table_info(sc_items)').all().map(row => row.name);
  const supplierColumns = db.prepare('PRAGMA table_info(sc_suppliers)').all().map(row => row.name);
  const purchaseOrderColumns = db.prepare('PRAGMA table_info(sc_purchase_orders)').all().map(row => row.name);
  assert.ok(warehouseColumns.includes('site_id'));
  assert.ok(itemColumns.includes('sector_binding_status'));
  assert.ok(supplierColumns.includes('sector_code'));
  assert.ok(purchaseOrderColumns.includes('sector_code'));

  const now = '2026-12-16T00:00:00.000Z';
  db.prepare('INSERT INTO organizations(id,name,created_at) VALUES(?,?,?)').run('org_sector_test','Sector Test',now);
  db.prepare('INSERT INTO users(id,email,password_hash,created_at) VALUES(?,?,?,?)').run('usr_sector_test','sector@example.invalid','test-hash',now);
  db.prepare('INSERT INTO memberships(user_id,organization_id,role,created_at) VALUES(?,?,?,?)').run('usr_sector_test','org_sector_test','member',now);
  db.prepare('INSERT INTO sites(id,organization_id,name,created_at,updated_at) VALUES(?,?,?,?,?)').run('site_sector_test','org_sector_test','Sector Site',now,now);
  db.prepare(`INSERT INTO organization_sector_assignments
    (id,organization_id,sector_code,status,created_at,updated_at)
    VALUES(?,?,?,?,?,?)`).run('osa_sector_test','org_sector_test','manufacturing_industrial','active',now,now);
  db.prepare(`INSERT INTO organization_sector_site_assignments
    (id,organization_id,sector_code,site_id,status,created_at,updated_at)
    VALUES(?,?,?,?,?,?,?)`).run('ossa_sector_test','org_sector_test','manufacturing_industrial','site_sector_test','active',now,now);

  db.prepare(`INSERT INTO membership_sector_site_grants
    (id,organization_id,user_id,sector_code,site_id,status,reason,granted_at)
    VALUES(?,?,?,?,?,?,?,?)`).run('msg_sector_test','org_sector_test','usr_sector_test','manufacturing_industrial','site_sector_test','active','initial test grant',now);

  db.prepare('INSERT INTO organizations(id,name,created_at) VALUES(?,?,?)').run('org_other_sector_test','Other Tenant',now);
  db.prepare('INSERT INTO sites(id,organization_id,name,created_at,updated_at) VALUES(?,?,?,?,?)')
    .run('site_other_sector_test','org_other_sector_test','Other Tenant Site',now,now);
  assert.throws(() => db.prepare(`INSERT INTO sc_warehouses
    (id,organization_id,warehouse_code,name,sector_code,created_by,created_at,updated_at,site_id)
    VALUES(?,?,?,?,?,?,?,?,?)`).run('wh_cross_tenant_test','org_sector_test','WH-X','Cross Tenant','manufacturing_industrial','usr_sector_test',now,now,'site_other_sector_test'),
    /WAREHOUSE_SECTOR_SITE_TENANT_MISMATCH/);
  assert.throws(() => db.prepare(`INSERT INTO sc_items
    (id,organization_id,sku,name,sector_code,item_type,sector_binding_status,created_by,created_at,updated_at)
    VALUES(?,?,?,?,?,?,?,?,?,?)`).run('item_unassigned_sector_test','org_sector_test','SKU-X','Wrong Sector','retail_distribution','material','assigned','usr_sector_test',now,now),
    /ITEM_SECTOR_NOT_ASSIGNED/);
  assert.throws(() => db.prepare(`INSERT INTO sc_suppliers
    (id,organization_id,supplier_code,name,sector_code,created_by,created_at,updated_at)
    VALUES(?,?,?,?,?,?,?,?)`).run('supplier_unassigned_sector_test','org_sector_test','SUP-X','Wrong Sector Supplier','retail_distribution','usr_sector_test',now,now),
    /SUPPLIER_SECTOR_NOT_ASSIGNED/);

  assert.equal(db.prepare("SELECT count(*) AS n FROM membership_sector_site_grants WHERE organization_id=? AND user_id=? AND status='active'").get('org_sector_test','usr_sector_test').n,1);
  assert.throws(() => db.prepare(`INSERT INTO membership_sector_site_grants
    (id,organization_id,user_id,sector_code,site_id,status,reason,granted_at)
    VALUES(?,?,?,?,?,?,?,?)`).run('msg_sector_duplicate','org_sector_test','usr_sector_test','manufacturing_industrial','site_sector_test','active','duplicate',now), /UNIQUE constraint failed/);
  assert.throws(() => db.prepare(`INSERT INTO membership_sector_site_grants
    (id,organization_id,user_id,sector_code,site_id,status,reason,granted_at)
    VALUES(?,?,?,?,?,?,?,?)`).run('msg_sector_forged','org_sector_test','usr_sector_test','retail_distribution','site_sector_test','active','forged sector',now), /FOREIGN KEY constraint failed/);

  db.prepare("UPDATE membership_sector_site_grants SET status='revoked',revoked_at=? WHERE id=?").run(now,'msg_sector_test');
  assert.equal(db.prepare("SELECT status FROM membership_sector_site_grants WHERE id=?").get('msg_sector_test').status,'revoked');
  assert.equal(db.prepare("SELECT count(*) AS n FROM membership_sector_site_grants WHERE organization_id=? AND user_id=? AND status='active'").get('org_sector_test','usr_sector_test').n,0);
});
