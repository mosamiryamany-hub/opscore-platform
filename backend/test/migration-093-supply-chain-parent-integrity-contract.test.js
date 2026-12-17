'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { CURRENT_SCHEMA_VERSION } = require('../src/schema-version');

const MIGRATION = path.resolve(__dirname, '..', 'sql', 'postgres', '093_supply_chain_parent_integrity.sql');
const read = () => fs.readFileSync(MIGRATION, 'utf8');

test('current schema includes PostgreSQL same-parent integrity triggers', () => {
  assert.equal(CURRENT_SCHEMA_VERSION, 39);
  const sql = read();
  for (const token of [
    'opscore_sc_item_lots_parent_integrity',
    'trg_sc_item_lots_parent_integrity',
    'opscore_sc_stock_reservations_parent_integrity',
    'trg_sc_stock_reservations_parent_integrity',
    'opscore_sc_inventory_ledger_parent_integrity',
    'trg_sc_inventory_ledger_parent_integrity'
  ]) {
    assert.ok(sql.includes(token), 'missing PostgreSQL migration component: ' + token);
  }
});

test('PostgreSQL reservation and ledger triggers bind bins to warehouses and lots to items', () => {
  const sql = read();
  assert.match(sql, /b\.warehouse_id\s*=\s*NEW\.warehouse_id/);
  assert.match(sql, /l\.item_id\s*=\s*NEW\.item_id/);
  assert.match(sql, /NEW\.item_id\s+IS NULL\s+OR\s+l\.item_id\s*=\s*NEW\.item_id/);
  assert.match(sql, /BEFORE INSERT\s+ON public\.sc_inventory_ledger/);
  assert.match(sql, /BEFORE INSERT OR UPDATE OF organization_id, item_id, warehouse_id, bin_id, lot_id\s+ON public\.sc_stock_reservations/);
});
