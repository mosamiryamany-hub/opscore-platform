'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { openDb } = require('../src/db');

const SQL_DIR = path.join(__dirname, '..', 'sql', 'sqlite');
const read = (n) => fs.readFileSync(path.join(SQL_DIR, n), 'utf8');

function open() {
  try {
    const B = require('better-sqlite3');
    const db = new B(':memory:');
    db.exec('PRAGMA foreign_keys = ON');
    return { exec: (s) => db.exec(s), run: (s, p) => db.prepare(s).run(...(p || [])),
             all: (s, p) => db.prepare(s).all(...(p || [])) };
  } catch (e) {
    const { DatabaseSync } = require('node:sqlite');
    const db = new DatabaseSync(':memory:');
    db.exec('PRAGMA foreign_keys = ON');
    return { exec: (s) => db.exec(s), run: (s, p) => db.prepare(s).run(...(p || [])),
             all: (s, p) => db.prepare(s).all(...(p || [])) };
  }
}

// Parent rows are seeded so every foreign key in 090/091 is genuinely satisfiable.
// Foreign-key enforcement is NOT disabled: the contract is tested against real parents.
function seedParents(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS organizations (id TEXT PRIMARY KEY);
           CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY);
           CREATE TABLE IF NOT EXISTS customers (id TEXT PRIMARY KEY, organization_id TEXT NOT NULL, UNIQUE(organization_id,id));`);
  db.run("INSERT INTO organizations (id) VALUES ('org1')");
  db.run("INSERT INTO organizations (id) VALUES ('org2')");
  db.run("INSERT INTO users (id) VALUES ('u1')");
  db.run("INSERT INTO customers (id,organization_id) VALUES ('c1','org1'),('c2','org2')");
}

function boot() {
  const db = open();
  seedParents(db);
  db.exec(read('090_supply_chain_customer_marketplace.sql'));
  db.exec(read('091_supply_chain_ledger_reservations_serials.sql'));
  const ts = "2026-12-13T00:00:00.000Z";
  db.run(`INSERT INTO sc_warehouses (id,organization_id,warehouse_code,name,created_by,created_at,updated_at)
          VALUES ('wh1','org1','WH1','Main','u1',?,?)`, [ts, ts]);
  db.run(`INSERT INTO sc_warehouses (id,organization_id,warehouse_code,name,created_by,created_at,updated_at)
          VALUES ('wh2','org2','WH2','Second','u1',?,?)`, [ts, ts]);
  db.run(`INSERT INTO sc_items (id,organization_id,sku,name,item_type,created_by,created_at,updated_at)
          VALUES ('it1','org1','SKU1','Widget','material','u1',?,?)`, [ts, ts]);
  db.run(`INSERT INTO sc_items (id,organization_id,sku,name,item_type,created_by,created_at,updated_at)
          VALUES ('it2','org2','SKU2','Widget 2','material','u1',?,?)`, [ts, ts]);
  db.run(`INSERT INTO sc_bins (id,organization_id,warehouse_id,bin_code,created_at)
          VALUES ('bin1','org1','wh1','A-01',?),('bin2','org2','wh2','B-01',?)`, [ts,ts]);
  db.run(`INSERT INTO sc_suppliers (id,organization_id,supplier_code,name,created_by,created_at,updated_at)
          VALUES ('sup1','org1','SUP1','Supplier One','u1',?,?),
                 ('sup2','org2','SUP2','Supplier Two','u1',?,?)`, [ts,ts,ts,ts]);
  return db;
}

test('PostgreSQL 091 protects the append-only ledger against UPDATE, DELETE and TRUNCATE', () => {
  const pg = fs.readFileSync(path.join(__dirname, '..', 'sql', 'postgres', '091_supply_chain_ledger_reservations_serials.sql'), 'utf8');
  assert.match(pg, /BEFORE UPDATE OR DELETE OR TRUNCATE ON public\.sc_inventory_ledger/);
  assert.match(pg, /OPSC_INVENTORY_LEDGER_IMMUTABLE/);
});

test('091 applies after 090 and creates the three new tables', () => {
  const db = boot();
  const names = db.all("SELECT name FROM sqlite_master WHERE type='table'").map((r) => r.name);
  for (const t of ['sc_item_lots', 'sc_stock_reservations', 'sc_inventory_ledger']) {
    assert.ok(names.includes(t), `missing table ${t}`);
  }
});


test('091 rejects cross-tenant and orphan references in lots, reservations and ledger rows', () => {
  const db = boot();

  assert.throws(() => db.run(
    `INSERT INTO sc_item_lots (id,organization_id,item_id,supplier_id,lot_code)
     VALUES ('bad-lot-item','org1','it2','sup1','LOT-X')`
  ), /FOREIGN KEY/i, 'a lot must reference an item in its own organization');

  assert.throws(() => db.run(
    `INSERT INTO sc_item_lots (id,organization_id,item_id,supplier_id,lot_code)
     VALUES ('bad-lot-supplier','org1','it1','sup2','LOT-Y')`
  ), /FOREIGN KEY/i, 'a lot must reference a supplier in its own organization');

  const reservation = (id, item, warehouse, bin) => db.run(
    `INSERT INTO sc_stock_reservations
     (id,organization_id,item_id,warehouse_id,bin_id,quantity,reference_type,reference_id,idempotency_key,actor_user_id)
     VALUES (?, 'org1', ?, ?, ?, 1, 'order', 'o1', ?, 'u1')`,
    [id,item,warehouse,bin,id]
  );
  assert.throws(() => reservation('bad-res-item','it2','wh1',null), /FOREIGN KEY/i);
  assert.throws(() => reservation('bad-res-warehouse','it1','wh2',null), /FOREIGN KEY/i);
  assert.throws(() => reservation('bad-res-bin','it1','wh1','bin2'), /FOREIGN KEY/i);

  assert.throws(() => db.run(
    `INSERT INTO sc_inventory_ledger
     (id,organization_id,item_id,warehouse_id,entry_type,quantity_delta,balance_after,idempotency_key)
     VALUES ('bad-ledger-item','org1','it2','wh1','receipt',1,1,'bad-ledger-item')`
  ), /FOREIGN KEY/i, 'ledger rows must reference an item in their own organization');

  assert.throws(() => db.run(
    `INSERT INTO sc_inventory_ledger
     (id,organization_id,warehouse_id,entry_type,quantity_delta,balance_after,idempotency_key)
     VALUES ('bad-ledger-warehouse','org1','wh2','receipt',1,1,'bad-ledger-warehouse')`
  ), /FOREIGN KEY/i, 'ledger rows must reference a warehouse in their own organization');
});

test('091 ledger is append-only: UPDATE and DELETE are refused', () => {
  const db = boot();
  db.run(`INSERT INTO sc_inventory_ledger (id,organization_id,entry_type,quantity_delta,balance_after,idempotency_key)
          VALUES ('l1','org1','receipt',10,10,'k1')`);
  assert.throws(() => db.run("UPDATE sc_inventory_ledger SET balance_after=99 WHERE id='l1'"), /SC_LEDGER_APPEND_ONLY/);
  assert.throws(() => db.run("DELETE FROM sc_inventory_ledger WHERE id='l1'"), /SC_LEDGER_APPEND_ONLY/);
});

test('091 rejects negative balances and zero deltas', () => {
  const db = boot();
  assert.throws(() => db.run(`INSERT INTO sc_inventory_ledger (id,organization_id,entry_type,quantity_delta,balance_after,idempotency_key)
    VALUES ('l2','org1','issue',-1,-5,'k2')`), /CHECK/i);
  assert.throws(() => db.run(`INSERT INTO sc_inventory_ledger (id,organization_id,entry_type,quantity_delta,balance_after,idempotency_key)
    VALUES ('l3','org1','issue',0,1,'k3')`), /CHECK/i);
});

test('091 enforces reservation idempotency per tenant', () => {
  const db = boot();
  const ins = `INSERT INTO sc_stock_reservations
    (id,organization_id,item_id,warehouse_id,quantity,reference_type,reference_id,idempotency_key,actor_user_id)
    VALUES (?,?,?, ?,2,'customer_order','o1',?, 'u1')`;
  db.run(ins, ['r1', 'org1', 'it1', 'wh1', 'idem-1']);
  assert.throws(() => db.run(ins, ['r2', 'org1', 'it1', 'wh1', 'idem-1']), /UNIQUE/i);
  db.run(ins, ['r3', 'org2', 'it2', 'wh2', 'idem-1']); // different tenant, same key -> allowed
});

test('091 rejects non-positive reservation quantity', () => {
  const db = boot();
  assert.throws(() => db.run(`INSERT INTO sc_stock_reservations
    (id,organization_id,item_id,warehouse_id,quantity,reference_type,reference_id,idempotency_key,actor_user_id)
    VALUES ('r9','org1','it1','wh1',0,'customer_order','o','k9','u1')`), /CHECK/i);
});

test('091 lot/serial identity: NULL-safe uniqueness, no mixing', () => {
  const db = boot();
  const ins = `INSERT INTO sc_item_lots (id,organization_id,item_id,lot_code,serial_number) VALUES (?,?,?,?,?)`;
  db.run(ins, ['a', 'org1', 'it1', 'L1', null]);
  assert.throws(() => db.run(ins, ['b', 'org1', 'it1', 'L1', null]), /UNIQUE/i);
  db.run(ins, ['c', 'org1', 'it1', null, 'S1']);
  assert.throws(() => db.run(ins, ['d', 'org1', 'it1', null, 'S1']), /UNIQUE/i);
  assert.throws(() => db.run(ins, ['e', 'org1', 'it1', null, null]), /CHECK/i);
});

test('091 atomic conditional reserve guard refuses requests above remaining stock', () => {
  const db = boot();
  db.run(`INSERT INTO sc_stock_balances (id,organization_id,item_id,warehouse_id,bin_id,on_hand,reserved,updated_at)
          VALUES ('b1','org1','it1','wh1',NULL,5,0,datetime('now'))`);
  // This is a single-connection serial contract test. Real concurrent execution must be proved by the PostgreSQL acceptance gate, not inferred from this SQLite fixture.
  const reserve = (q) => {
    try {
      const r = db.run(`UPDATE sc_stock_balances SET reserved = reserved + ?
        WHERE id='b1' AND reserved + ? <= on_hand`, [q, q]);
      return r && typeof r.changes === 'number' ? r.changes : 0;
    } catch (e) { return 0; }
  };
  assert.strictEqual(reserve(3), 1, 'first 3 of 5 must succeed');
  assert.strictEqual(reserve(3), 0, 'over-reservation must be refused');
  assert.strictEqual(reserve(2), 1, 'exact remaining must succeed');
  assert.strictEqual(reserve(0.1), 0, 'exhausted balance must refuse');
  const row = db.all("SELECT on_hand, reserved FROM sc_stock_balances WHERE id='b1'")[0];
  assert.strictEqual(row.reserved, 5);
  assert.ok(row.reserved <= row.on_hand, 'reserved must never exceed on_hand');
});


test('runtime SQLite open applies migrations 091 and 092 instead of leaving them as inert SQL files', () => {
  const db = openDb(':memory:');
  try {
    const version = db.prepare('PRAGMA user_version').get().user_version;
    assert.equal(version, 32);
    for (const table of ['sc_item_lots', 'sc_stock_reservations', 'sc_inventory_ledger']) {
      const found = db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(table);
      assert.ok(found, 'runtime migration must create ' + table);
    }
    const triggers = db.prepare("SELECT name FROM sqlite_master WHERE type='trigger' AND tbl_name='sc_inventory_ledger'").all().map(x => x.name);
    assert.deepEqual(triggers.sort(), ['trg_sc_ledger_no_delete','trg_sc_ledger_no_update']);
    assert.ok(db.prepare("SELECT 1 FROM sqlite_master WHERE type='index' AND name='idx_sc_ledger_item_time'").get());
  } finally { db.close(); }
});
