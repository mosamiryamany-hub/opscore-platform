'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { openDb } = require('../src/db');

const root=path.resolve(__dirname,'..');
const postgres=fs.readFileSync(path.join(root,'sql/postgres/090_supply_chain_customer_marketplace.sql'),'utf8');
const postgres125=fs.readFileSync(path.join(root,'sql/postgres/125_restore_inventory_immutable_runtime_acl.sql'),'utf8');
const appendOnly=['sc_stock_movements','sc_stock_transfers','sc_customer_order_events'];
const tenantTables=[
 'sc_warehouses','sc_bins','sc_items','sc_suppliers','sc_supplier_items','sc_stock_balances','sc_stock_transfers',
 'sc_stock_movements','sc_purchase_orders','sc_purchase_order_lines','sc_goods_receipts','sc_goods_receipt_lines',
 'sc_customer_orders','sc_customer_order_lines','sc_customer_order_events','sc_shipments'
];

test('PostgreSQL 090 provisions every supply-chain table under forced tenant RLS',()=>{
  const match=postgres.match(/FOREACH t IN ARRAY ARRAY\[([\s\S]*?)\]/);
  assert.ok(match,'tenant RLS table list exists');
  const listed=[...match[1].matchAll(/'((?:sc_)[a-z_]+)'/g)].map(x=>x[1]);
  assert.deepEqual([...listed].sort(),[...tenantTables].sort());
  assert.match(postgres,/ALTER TABLE public\.%I ENABLE ROW LEVEL SECURITY/);
  assert.match(postgres,/ALTER TABLE public\.%I FORCE ROW LEVEL SECURITY/);
  assert.match(postgres,/opscore_tenant_isolation/);
  assert.match(postgres,/opscore_tenant_boundary_guard/);
  assert.match(postgres,/public\.opscore_current_tenant\(\)/);
  assert.match(postgres,/OPSC_SUPPLY_TENANT_CONTEXT_REQUIRED/);
  assert.match(postgres,/COALESCE\(bin_id,''\)/);
});

test('PostgreSQL runtime grants are append-only for ledger, transfer and order timeline evidence',()=>{
  for(const table of appendOnly) assert.match(postgres125,new RegExp('public\\\\.'+table));
  assert.match(postgres125,/REVOKE UPDATE, DELETE ON TABLE[\\s\\S]*sc_stock_movements[\\s\\S]*sc_stock_transfers[\\s\\S]*sc_customer_order_events[\\s\\S]*FROM opscore_runtime/);
  assert.match(postgres125,/GRANT SELECT, INSERT ON TABLE[\\s\\S]*sc_stock_movements[\\s\\S]*sc_stock_transfers[\\s\\S]*sc_customer_order_events[\\s\\S]*TO opscore_runtime/);
});

test('SQLite 090 creates the same tenant supply tables and append-only evidence triggers',()=>{
  const db=openDb(':memory:');
  try {
    const names=db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name LIKE 'sc_%'").all().map(x=>x.name);
    for(const table of tenantTables) assert.ok(names.includes(table),'missing '+table);
    for(const table of appendOnly){
      const triggers=db.prepare("SELECT name FROM sqlite_master WHERE type='trigger' AND tbl_name=?").all(table).map(x=>x.name);
      assert.equal(triggers.length,2,'expected update/delete immutability triggers for '+table);
    }
    const unique=db.prepare("SELECT sql FROM sqlite_master WHERE type='index' AND name='uq_sc_stock_balance_slot'").get();
    assert.match(unique.sql,/COALESCE\(bin_id,''\)/);
  } finally { db.close(); }
});

test('SQLite rejects mutation and deletion of stock ledger, transfer and order timeline evidence',()=>{
  const db=openDb(':memory:');
  try {
    db.exec('PRAGMA foreign_keys=OFF');
    const t='2026-12-13T00:00:00.000Z';
    db.prepare("INSERT INTO sc_stock_movements (id,organization_id,item_id,warehouse_id,movement_type,quantity_delta,balance_after,reason,actor_user_id,created_at) VALUES ('m1','o','i','w','receipt',1,1,'test','u',?)").run(t);
    db.prepare("INSERT INTO sc_stock_transfers (id,organization_id,item_id,from_warehouse_id,to_warehouse_id,quantity,reason,actor_user_id,created_at) VALUES ('x1','o','i','w1','w2',1,'test','u',?)").run(t);
    db.prepare("INSERT INTO sc_customer_order_events (id,organization_id,order_id,event_type,actor_type,note,metadata_json,created_at) VALUES ('e1','o','ord','submitted','system','','{}',?)").run(t);
    assert.throws(()=>db.prepare("UPDATE sc_stock_movements SET reason='changed' WHERE id='m1'").run(),/IMMUTABLE_STOCK_LEDGER/);
    assert.throws(()=>db.prepare("DELETE FROM sc_stock_movements WHERE id='m1'").run(),/IMMUTABLE_STOCK_LEDGER/);
    assert.throws(()=>db.prepare("UPDATE sc_stock_transfers SET reason='changed' WHERE id='x1'").run(),/IMMUTABLE_STOCK_TRANSFER/);
    assert.throws(()=>db.prepare("DELETE FROM sc_stock_transfers WHERE id='x1'").run(),/IMMUTABLE_STOCK_TRANSFER/);
    assert.throws(()=>db.prepare("UPDATE sc_customer_order_events SET note='changed' WHERE id='e1'").run(),/IMMUTABLE_ORDER_TIMELINE/);
    assert.throws(()=>db.prepare("DELETE FROM sc_customer_order_events WHERE id='e1'").run(),/IMMUTABLE_ORDER_TIMELINE/);
  } finally { db.close(); }
});
