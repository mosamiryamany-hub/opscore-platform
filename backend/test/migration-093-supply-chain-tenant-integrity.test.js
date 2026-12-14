'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const SQL_DIR = path.join(__dirname, '..', 'sql', 'sqlite');
const read = (name) => fs.readFileSync(path.join(SQL_DIR, name), 'utf8');

function open() {
  try {
    const BetterSqlite = require('better-sqlite3');
    const db = new BetterSqlite(':memory:');
    db.exec('PRAGMA foreign_keys = ON');
    return {
      exec: (sql) => db.exec(sql),
      run: (sql, params) => db.prepare(sql).run(...(params || [])),
      all: (sql, params) => db.prepare(sql).all(...(params || []))
    };
  } catch (_) {
    const { DatabaseSync } = require('node:sqlite');
    const db = new DatabaseSync(':memory:');
    db.exec('PRAGMA foreign_keys = ON');
    return {
      exec: (sql) => db.exec(sql),
      run: (sql, params) => db.prepare(sql).run(...(params || [])),
      all: (sql, params) => db.prepare(sql).all(...(params || []))
    };
  }
}

function boot() {
  const db = open();
  db.exec(`CREATE TABLE organizations (id TEXT PRIMARY KEY);
           CREATE TABLE users (id TEXT PRIMARY KEY);
           CREATE TABLE customers (id TEXT PRIMARY KEY, organization_id TEXT NOT NULL, UNIQUE(organization_id,id));`);
  db.run("INSERT INTO organizations(id) VALUES ('org1'),('org2')");
  db.run("INSERT INTO users(id) VALUES ('u1')");
  db.run("INSERT INTO customers(id,organization_id) VALUES ('c1','org1'),('c2','org2')");
  db.exec(read('090_supply_chain_customer_marketplace.sql'));
  db.exec(read('091_supply_chain_ledger_reservations_serials.sql'));
  const ts = '2026-12-14T00:00:00.000Z';
  db.run(`INSERT INTO sc_warehouses(id,organization_id,warehouse_code,name,created_by,created_at,updated_at)
          VALUES ('wh1','org1','WH1','One','u1',?,?),('wh2','org2','WH2','Two','u1',?,?)`, [ts,ts,ts,ts]);
  db.run(`INSERT INTO sc_items(id,organization_id,sku,name,item_type,created_by,created_at,updated_at)
          VALUES ('it1','org1','SKU1','Item One','material','u1',?,?),('it2','org2','SKU2','Item Two','material','u1',?,?)`, [ts,ts,ts,ts]);
  db.run(`INSERT INTO sc_suppliers(id,organization_id,supplier_code,name,created_by,created_at,updated_at)
          VALUES ('sup1','org1','SUP1','Supplier One','u1',?,?),('sup2','org2','SUP2','Supplier Two','u1',?,?)`, [ts,ts,ts,ts]);
  db.run(`INSERT INTO sc_bins(id,organization_id,warehouse_id,bin_code,created_at)
          VALUES ('bin1','org1','wh1','BIN1',?),('bin2','org2','wh2','BIN2',?)`, [ts,ts]);
  db.exec(read('093_supply_chain_tenant_reference_guards.sql'));
  db.run(`INSERT INTO sc_item_lots(id,organization_id,item_id,supplier_id,lot_code)
          VALUES ('lot1','org1','it1','sup1','LOT1'),('lot2','org2','it2','sup2','LOT2')`);
  return db;
}

test('093 rejects cross-tenant item and supplier references for lots', () => {
  const db = boot();
  assert.throws(
    () => db.run("INSERT INTO sc_item_lots(id,organization_id,item_id,lot_code) VALUES ('bad-lot','org1','it2','BAD')"),
    /SC_ITEM_LOT_TENANT_REFERENCE_MISMATCH/
  );
  assert.throws(
    () => db.run("INSERT INTO sc_item_lots(id,organization_id,item_id,supplier_id,lot_code) VALUES ('bad-supplier','org1','it1','sup2','BAD')"),
    /SC_ITEM_LOT_TENANT_REFERENCE_MISMATCH/
  );
  assert.throws(
    () => db.run("UPDATE sc_item_lots SET supplier_id='sup2' WHERE id='lot1'"),
    /SC_ITEM_LOT_TENANT_REFERENCE_MISMATCH/
  );
});

test('093 rejects cross-tenant and cross-parent reservation references', () => {
  const db = boot();
  const base = `INSERT INTO sc_stock_reservations
    (id,organization_id,item_id,warehouse_id,bin_id,lot_id,quantity,reference_type,reference_id,idempotency_key,actor_user_id)
    VALUES ('r-bad','org1',?,?,?,?,1,'customer_order','o1','idem-bad','u1')`;
  assert.throws(() => db.run(base, ['it2','wh1',null,null]), /SC_STOCK_RESERVATION_TENANT_REFERENCE_MISMATCH/);
  assert.throws(() => db.run(base, ['it1','wh2',null,null]), /SC_STOCK_RESERVATION_TENANT_REFERENCE_MISMATCH/);
  assert.throws(() => db.run(base, ['it1','wh1','bin2',null]), /SC_STOCK_RESERVATION_TENANT_REFERENCE_MISMATCH/);
  assert.throws(() => db.run(base, ['it1','wh1','bin1','lot2']), /SC_STOCK_RESERVATION_TENANT_REFERENCE_MISMATCH/);
  db.run(`INSERT INTO sc_stock_reservations
    (id,organization_id,item_id,warehouse_id,bin_id,lot_id,quantity,reference_type,reference_id,idempotency_key,actor_user_id)
    VALUES ('r-good','org1','it1','wh1','bin1','lot1',1,'customer_order','o1','idem-good','u1')`);
  assert.throws(
    () => db.run("UPDATE sc_stock_reservations SET item_id='it2' WHERE id='r-good'"),
    /SC_STOCK_RESERVATION_TENANT_REFERENCE_MISMATCH/
  );
});

test('093 rejects cross-tenant and inconsistent ledger references while allowing valid append-only entries', () => {
  const db = boot();
  const insert = `INSERT INTO sc_inventory_ledger
    (id,organization_id,item_id,warehouse_id,bin_id,lot_id,entry_type,quantity_delta,balance_after,idempotency_key,actor_user_id)
    VALUES (?,?,?,?,?,?,'receipt',1,1,?, 'u1')`;
  assert.throws(() => db.run(insert, ['l1','org1','it2','wh1',null,null,'k1']), /SC_INVENTORY_LEDGER_TENANT_REFERENCE_MISMATCH/);
  assert.throws(() => db.run(insert, ['l2','org1','it1','wh2',null,null,'k2']), /SC_INVENTORY_LEDGER_TENANT_REFERENCE_MISMATCH/);
  assert.throws(() => db.run(insert, ['l3','org1','it1','wh1','bin2',null,'k3']), /SC_INVENTORY_LEDGER_TENANT_REFERENCE_MISMATCH/);
  assert.throws(() => db.run(insert, ['l4','org1','it1','wh1','bin1','lot2','k4']), /SC_INVENTORY_LEDGER_TENANT_REFERENCE_MISMATCH/);
  db.run(insert, ['l-good','org1','it1','wh1','bin1','lot1','k-good']);
  assert.throws(() => db.run("UPDATE sc_inventory_ledger SET balance_after=2 WHERE id='l-good'"), /SC_LEDGER_APPEND_ONLY/);
});

test('runtime SQLite schema 33 installs all tenant-reference guards', () => {
  const { openDb } = require('../src/db');
  const db = openDb(':memory:');
  try {
    assert.equal(db.prepare('PRAGMA user_version').get().user_version, 33);
    const names = db.prepare("SELECT name FROM sqlite_master WHERE type='trigger'").all().map((x) => x.name);
    for (const name of [
      'trg_sc_item_lots_tenant_refs_insert',
      'trg_sc_item_lots_tenant_refs_update',
      'trg_sc_stock_reservations_tenant_refs_insert',
      'trg_sc_stock_reservations_tenant_refs_update',
      'trg_sc_inventory_ledger_tenant_refs_insert'
    ]) assert.ok(names.includes(name), 'missing migration 093 trigger ' + name);
  } finally {
    db.close();
  }
});
