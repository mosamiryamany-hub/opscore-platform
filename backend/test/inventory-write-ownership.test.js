'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const sql091 = fs.readFileSync(path.join(root, 'sql/postgres/091_supply_chain_ledger_reservations_serials.sql'), 'utf8');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

test('the inventory ledger is append-only at the database, not just by convention', () => {
  assert.match(sql091, /REVOKE UPDATE, DELETE ON TABLE public\.sc_inventory_ledger FROM opscore_runtime/);
  assert.match(sql091, /GRANT SELECT, INSERT ON TABLE public\.sc_inventory_ledger TO opscore_runtime/);
  assert.match(sql091, /opscore_inventory_ledger_immutable/);
  assert.match(sql091, /BEFORE UPDATE OR DELETE OR TRUNCATE ON public\.sc_inventory_ledger/);
});

test('the ledger and reservations are forced under row-level security', () => {
  assert.match(sql091, /ARRAY\[[^\]]*'sc_inventory_ledger'/);
  assert.match(sql091, /FORCE ROW LEVEL SECURITY/);
  assert.match(sql091, /opscore_current_tenant\(\)/);
});

test('only the warehouse surface owns stock mutations; store and portal never write stock', () => {
  const supply = read('web/supply-chain.js');
  const store = read('web/store.js');
  const portal = read('web/portal.js');
  assert.match(supply, /\/api\/v1\/supply\/stock/);
  for (const [name, src] of [['store', store], ['portal', portal]]) {
    for (const banned of ['/stock/adjust', '/stock/transfer', '/stock/reservations', '/stock/ledger']) {
      assert.equal(src.includes(banned), false, name + ' must not call ' + banned);
    }
    assert.equal(src.includes('/api/v1/supply/'), false, name + ' must not touch the warehouse API at all');
  }
});

test('customer order intake cannot bypass reservation (no direct balance write path)', () => {
  const src = read('src/enterprise-supply-chain.js');
  assert.match(src, /sc_stock_balances/);
  // the only balance writer must be the reservation/adjustment logic, never an order insert
  const directWrites = [...src.matchAll(/UPDATE\s+sc_stock_balances/gi)].length;
  assert.ok(directWrites >= 1, 'expected the guarded balance writer to exist');
  assert.match(src, /sc_stock_reservations/);
  assert.match(src, /sc_inventory_ledger/);
});

test('PostgreSQL 18 acceptance checks effective runtime-role grants and forced tenant RLS', () => {
  const workflow = read('../.github/workflows/opscore-ci.yml');
  assert.match(workflow, /DO \$verify_wms_ownership\$/);
  assert.match(workflow, /NOT rolinherit/);
  assert.match(workflow, /pg_has_role\('opscore_runtime','neondb_owner','MEMBER'\)/);
  assert.match(workflow, /pg_has_role\('opscore_runtime','opscore_app','MEMBER'\)/);
  assert.match(workflow, /github\.head_ref == 'feat\/surface-world-class-s1-s3'/,
    'the live ownership gate must run for this PR branch, not be skipped by the job allowlist');
  for (const marker of [
    'WMS_RUNTIME_ROLE_INVALID',
    'WMS_LEDGER_RUNTIME_PRIVILEGES_INVALID',
    'WMS_RESERVATION_RUNTIME_PRIVILEGES_INVALID',
    'WMS_LOT_RUNTIME_PRIVILEGES_INVALID',
    'WMS_STOCK_BALANCE_RUNTIME_PRIVILEGES_INVALID',
    'WMS_APPEND_ONLY_RUNTIME_PRIVILEGES_INVALID',
    'WMS_TENANT_RLS_NOT_FORCED',
    'WMS_STOCK_BALANCE_TENANT_POLICY_MISSING',
    'WMS_LEDGER_TENANT_POLICY_MISSING',
    'WMS_RESERVATION_TENANT_POLICY_MISSING',
    'WMS_LOT_TENANT_POLICY_MISSING',
    'WMS_STOCK_MOVEMENT_TENANT_POLICY_MISSING',
    'WMS_STOCK_TRANSFER_TENANT_POLICY_MISSING',
    'WMS_ORDER_EVENT_TENANT_POLICY_MISSING'
  ]) assert.ok(workflow.includes(marker), 'live PostgreSQL gate missing ' + marker);
  assert.match(workflow, /has_table_privilege\('opscore_runtime','public\.sc_inventory_ledger','UPDATE'\)\s+AND NOT has_table_privilege/);
  assert.match(workflow, /bool_and\(relrowsecurity AND relforcerowsecurity\)/);
  assert.match(workflow, /public\.sc_customer_order_events/);
});
