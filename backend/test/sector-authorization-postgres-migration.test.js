'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const migration094 = fs.readFileSync(path.join(root,'sql/postgres/094_persisted_sector_site_authorization.sql'),'utf8');
const migration095 = fs.readFileSync(path.join(root,'sql/postgres/095_supply_warehouse_site_binding.sql'),'utf8');

test('PostgreSQL sector authorization migration enforces tenant RLS and grants the runtime role', () => {
  for (const table of ['organization_sector_assignments','organization_sector_site_assignments','membership_sector_site_grants']) {
    assert.match(migration094,new RegExp("'"+table+"'"));
  }
  assert.match(migration094,/ALTER TABLE public\.%I ENABLE ROW LEVEL SECURITY/);
  assert.match(migration094,/ALTER TABLE public\.%I FORCE ROW LEVEL SECURITY/);
  assert.match(migration094,/opscore_current_tenant\(\)/);
  assert.match(migration094,/AS RESTRICTIVE/);
  assert.match(migration094,/EXECUTE 'GRANT SELECT,INSERT,UPDATE,DELETE ON public\.membership_sector_site_grants TO opscore_runtime'/);
});

test('PostgreSQL warehouse binding migration quarantines legacy records without inferred sector/site backfills', () => {
  assert.match(migration095,/ADD COLUMN IF NOT EXISTS site_id text/);
  assert.match(migration095,/ADD COLUMN IF NOT EXISTS sector_code text/);
  assert.match(migration095,/sector_binding_status text NOT NULL DEFAULT 'unassigned'/);
  assert.match(migration095,/FOREIGN KEY \(organization_id,site_id\)/);
  assert.doesNotMatch(migration095,/UPDATE public\.sc_warehouses SET site_id/);
  assert.doesNotMatch(migration095,/UPDATE public\.sc_suppliers SET sector_code/);
  assert.doesNotMatch(migration095,/UPDATE public\.sc_purchase_orders SET sector_code/);
});
