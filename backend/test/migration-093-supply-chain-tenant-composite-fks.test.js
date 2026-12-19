'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { openDb, CURRENT_SCHEMA_VERSION } = require('../src/db');

const SQL = path.resolve(__dirname, '..', 'sql', 'sqlite');
const read = name => fs.readFileSync(path.join(SQL, name), 'utf8');

function seedLegacyDatabase(file, invalidTenantReference = false) {
  const db = openDb(file);
  let inTransaction = false;
  try {
    db.exec('PRAGMA foreign_keys = OFF');
    db.exec('BEGIN IMMEDIATE');
    inTransaction = true;
    db.exec('DROP TABLE sc_inventory_ledger');
    db.exec('DROP TABLE sc_stock_reservations');
    db.exec('DROP TABLE sc_item_lots');
    db.exec(read('091_supply_chain_ledger_reservations_serials.sql'));
    db.exec(read('092_supply_chain_force_rls_all.sql'));

    const now = '2026-12-15T00:00:00.000Z';
    db.prepare('INSERT INTO organizations (id,name,created_at) VALUES (?,?,?)').run('org-a','Org A',now);
    db.prepare('INSERT INTO organizations (id,name,created_at) VALUES (?,?,?)').run('org-b','Org B',now);
    db.prepare('INSERT INTO users (id,email,password_hash,status,created_at) VALUES (?,?,?,?,?)').run('user-a','a@example.test','x','active',now);
    db.prepare('INSERT INTO users (id,email,password_hash,status,created_at) VALUES (?,?,?,?,?)').run('user-b','b@example.test','x','active',now);

    for (const [id,org,code] of [['wh-a','org-a','WH-A'],['wh-b','org-b','WH-B']]) {
      db.prepare('INSERT INTO sc_warehouses (id,organization_id,warehouse_code,name,created_by,created_at,updated_at) VALUES (?,?,?,?,?,?,?)')
        .run(id,org,code,code,org === 'org-a' ? 'user-a' : 'user-b',now,now);
    }
    for (const [id,org,warehouse,code] of [['bin-a','org-a','wh-a','A-01'],['bin-b','org-b','wh-b','B-01']]) {
      db.prepare('INSERT INTO sc_bins (id,organization_id,warehouse_id,bin_code,created_at) VALUES (?,?,?,?,?)')
        .run(id,org,warehouse,code,now);
    }
    for (const [id,org,sku,user] of [['item-a','org-a','SKU-A','user-a'],['item-b','org-b','SKU-B','user-b']]) {
      db.prepare('INSERT INTO sc_items (id,organization_id,sku,name,item_type,created_by,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?)')
        .run(id,org,sku,sku,'material',user,now,now);
    }
    for (const [id,org,code,user] of [['supplier-a','org-a','SUP-A','user-a'],['supplier-b','org-b','SUP-B','user-b']]) {
      db.prepare('INSERT INTO sc_suppliers (id,organization_id,supplier_code,name,created_by,created_at,updated_at) VALUES (?,?,?,?,?,?,?)')
        .run(id,org,code,code,user,now,now);
    }

    db.prepare('INSERT INTO sc_warehouses (id,organization_id,warehouse_code,name,created_by,created_at,updated_at) VALUES (?,?,?,?,?,?,?)')
      .run('warehouse-a2','org-a','WH-A2','WH-A2','user-a',now,now);
    db.prepare('INSERT INTO sc_bins (id,organization_id,warehouse_id,bin_code,created_at) VALUES (?,?,?,?,?)')
      .run('bin-a2','org-a','warehouse-a2','A-02',now);
    db.prepare('INSERT INTO sc_items (id,organization_id,sku,name,item_type,created_by,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?)')
      .run('item-a2','org-a','SKU-A2','SKU-A2','material','user-a',now,now);

    const lotId = invalidTenantReference ? 'lot-bad' : 'lot-a';
    const lotItem = invalidTenantReference ? 'item-b' : 'item-a';
    db.prepare('INSERT INTO sc_item_lots (id,organization_id,item_id,supplier_id,lot_code) VALUES (?,?,?,?,?)')
      .run(lotId,'org-a',lotItem,'supplier-a','LOT-A');
    db.prepare('INSERT INTO sc_stock_reservations (id,organization_id,item_id,warehouse_id,bin_id,lot_id,quantity,reference_type,reference_id,idempotency_key,actor_user_id) VALUES (?,?,?,?,?,?,?,?,?,?,?)')
      .run('reservation-a','org-a','item-a','wh-a','bin-a',lotId,1,'order','order-a','idem-a','user-a');
    db.prepare('INSERT INTO sc_inventory_ledger (id,organization_id,item_id,warehouse_id,bin_id,lot_id,entry_type,quantity_delta,balance_after,idempotency_key,actor_user_id) VALUES (?,?,?,?,?,?,?,?,?,?,?)')
      .run('ledger-a','org-a','item-a','wh-a','bin-a',lotId,'receipt',1,1,'ledger-idem-a','user-a');
    db.exec('PRAGMA user_version = 32');
    db.exec('COMMIT');
    inTransaction = false;
  } catch (error) {
    if (inTransaction) {
      try { db.exec('ROLLBACK'); } catch {}
    }
    throw error;
  } finally {
    db.exec('PRAGMA foreign_keys = ON');
    db.close();
  }
}

function temporaryDatabase(t) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'opscore-sqlite-093-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  return path.join(directory, 'legacy.sqlite');
}

test('093 upgrades version-32 rows without loss and enforces tenant-composite references', t => {
  const file = temporaryDatabase(t);
  seedLegacyDatabase(file);
  const db = openDb(file);
  try {
    assert.equal(db.prepare('PRAGMA user_version').get().user_version, CURRENT_SCHEMA_VERSION);
    assert.equal(db.prepare('PRAGMA foreign_keys').get().foreign_keys, 1);
    assert.equal(db.prepare('SELECT COUNT(*) n FROM sc_item_lots').get().n, 1);
    assert.equal(db.prepare('SELECT COUNT(*) n FROM sc_stock_reservations').get().n, 1);
    assert.equal(db.prepare('SELECT COUNT(*) n FROM sc_inventory_ledger').get().n, 1);
    for (const table of ['sc_item_lots','sc_stock_reservations','sc_inventory_ledger']) {
      assert.deepEqual(db.prepare('PRAGMA foreign_key_check(' + table + ')').all(), []);
    }

    const lotItemFk = db.prepare("PRAGMA foreign_key_list('sc_item_lots')").all()
      .filter(row => row.table === 'sc_items').sort((a,b) => a.seq-b.seq);
    assert.deepEqual(lotItemFk.map(row => [row.from,row.to]), [
      ['organization_id','organization_id'], ['item_id','id']
    ]);
    const reservationWarehouseFk = db.prepare("PRAGMA foreign_key_list('sc_stock_reservations')").all()
      .filter(row => row.table === 'sc_warehouses').sort((a,b) => a.seq-b.seq);
    assert.deepEqual(reservationWarehouseFk.map(row => [row.from,row.to]), [
      ['organization_id','organization_id'], ['warehouse_id','id']
    ]);

    assert.throws(() => db.prepare(
      'INSERT INTO sc_item_lots (id,organization_id,item_id,supplier_id,lot_code) VALUES (?,?,?,?,?)'
    ).run('lot-cross-tenant','org-a','item-b','supplier-a','LOT-BAD'), /SC_ITEM_LOT_TENANT_REFERENCE_MISMATCH/);
    assert.throws(() => db.prepare(
      'INSERT INTO sc_stock_reservations (id,organization_id,item_id,warehouse_id,quantity,reference_type,reference_id,idempotency_key,actor_user_id) VALUES (?,?,?,?,?,?,?,?,?)'
    ).run('reservation-cross','org-a','item-a','wh-b',1,'order','order-b','idem-cross','user-a'), /SC_STOCK_RESERVATION_TENANT_REFERENCE_MISMATCH/);
    assert.throws(() => db.prepare(
      'INSERT INTO sc_inventory_ledger (id,organization_id,item_id,entry_type,quantity_delta,balance_after,idempotency_key) VALUES (?,?,?,?,?,?,?)'
    ).run('ledger-cross','org-a','item-b','receipt',1,1,'ledger-cross'), /SC_INVENTORY_LEDGER_TENANT_REFERENCE_MISMATCH/);

    // Same-tenant is not enough: a bin must belong to the selected warehouse,
    // and a reservation/ledger lot must belong to the selected item.
    assert.throws(() => db.prepare(
      'INSERT INTO sc_stock_reservations (id,organization_id,item_id,warehouse_id,bin_id,quantity,reference_type,reference_id,idempotency_key,actor_user_id) VALUES (?,?,?,?,?,?,?,?,?,?)'
    ).run('reservation-wrong-bin-parent','org-a','item-a','warehouse-a2','bin-a',1,'order','order-parent','idem-parent','user-a'),
      /SC_STOCK_RESERVATION_TENANT_REFERENCE_MISMATCH/);
    assert.throws(() => db.prepare(
      'INSERT INTO sc_stock_reservations (id,organization_id,item_id,warehouse_id,lot_id,quantity,reference_type,reference_id,idempotency_key,actor_user_id) VALUES (?,?,?,?,?,?,?,?,?,?)'
    ).run('reservation-wrong-lot-parent','org-a','item-a2','warehouse-a','lot-a',1,'order','order-parent-2','idem-parent-2','user-a'),
      /SC_STOCK_RESERVATION_TENANT_REFERENCE_MISMATCH/);
    assert.throws(() => db.prepare(
      'INSERT INTO sc_inventory_ledger (id,organization_id,item_id,warehouse_id,bin_id,entry_type,quantity_delta,balance_after,idempotency_key) VALUES (?,?,?,?,?,?,?,?,?)'
    ).run('ledger-wrong-bin-parent','org-a','item-a','warehouse-a2','bin-a','receipt',1,1,'ledger-parent'),
      /SC_INVENTORY_LEDGER_TENANT_REFERENCE_MISMATCH/);
    assert.throws(() => db.prepare(
      'INSERT INTO sc_inventory_ledger (id,organization_id,item_id,warehouse_id,lot_id,entry_type,quantity_delta,balance_after,idempotency_key) VALUES (?,?,?,?,?,?,?,?,?)'
    ).run('ledger-wrong-lot-parent','org-a','item-a2','warehouse-a','lot-a','receipt',1,1,'ledger-parent-2'),
      /SC_INVENTORY_LEDGER_TENANT_REFERENCE_MISMATCH/);
    assert.throws(() => db.prepare("UPDATE sc_stock_reservations SET item_id='item-a2' WHERE id='reservation-a'").run(),
      /SC_STOCK_RESERVATION_TENANT_REFERENCE_MISMATCH/);
    assert.throws(() => db.prepare("UPDATE sc_inventory_ledger SET balance_after=9 WHERE id='ledger-a'").run(), /SC_LEDGER_APPEND_ONLY/);
  } finally {
    db.close();
  }
});

test('093 rejects pre-existing cross-tenant rows, rolls back intact, and succeeds on retry after repair', t => {
  const file = temporaryDatabase(t);
  seedLegacyDatabase(file, true);
  assert.throws(() => openDb(file), /SC_ITEM_LOT_TENANT_REFERENCE_MISMATCH|SQLITE_MIGRATION_093_FOREIGN_KEY_CHECK_FAILED/);

  const raw = new DatabaseSync(file);
  try {
    assert.equal(raw.prepare('PRAGMA user_version').get().user_version, 32);
    assert.equal(raw.prepare("SELECT COUNT(*) n FROM sc_item_lots WHERE id='lot-bad'").get().n, 1);
    assert.equal(raw.prepare('SELECT COUNT(*) n FROM sc_stock_reservations').get().n, 1);
    assert.equal(raw.prepare('SELECT COUNT(*) n FROM sc_inventory_ledger').get().n, 1);
    assert.equal(raw.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='sc_item_lots_legacy_v32'").get(), undefined);
    raw.prepare("UPDATE sc_item_lots SET item_id='item-a' WHERE id='lot-bad'").run();
  } finally {
    raw.close();
  }

  const retried = openDb(file);
  try {
    assert.equal(retried.prepare('PRAGMA user_version').get().user_version, 56);
    assert.equal(retried.prepare('SELECT COUNT(*) n FROM sc_item_lots').get().n, 1);
    assert.equal(retried.prepare('SELECT COUNT(*) n FROM sc_stock_reservations').get().n, 1);
    assert.equal(retried.prepare('SELECT COUNT(*) n FROM sc_inventory_ledger').get().n, 1);
    assert.deepEqual(retried.prepare('PRAGMA foreign_key_check').all(), []);
  } finally {
    retried.close();
  }
});

test('093 SQL preserves append-only ledger triggers and tenant-scoped indexes', () => {
  const sql = read('093_supply_chain_tenant_composite_foreign_keys.sql');
  assert.match(sql, /FOREIGN KEY \(organization_id,item_id\) REFERENCES sc_items\(organization_id,id\)/);
  assert.match(sql, /FOREIGN KEY \(organization_id,warehouse_id\) REFERENCES sc_warehouses\(organization_id,id\)/);
  assert.match(sql, /FOREIGN KEY \(organization_id,bin_id\) REFERENCES sc_bins\(organization_id,id\)/);
  assert.match(sql, /FOREIGN KEY \(organization_id,lot_id\) REFERENCES sc_item_lots\(organization_id,id\)/);
  assert.match(sql, /FOREIGN KEY \(organization_id,supplier_id\) REFERENCES sc_suppliers\(organization_id,id\)/);
  assert.match(sql, /trg_sc_ledger_no_update/);
  assert.match(sql, /trg_sc_ledger_no_delete/);
});
