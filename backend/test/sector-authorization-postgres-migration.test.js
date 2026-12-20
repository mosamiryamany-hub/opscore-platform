'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { openDb, CURRENT_SCHEMA_VERSION } = require('../src/db');

const root = path.resolve(__dirname, '..');
const migration094 = fs.readFileSync(path.join(root,'sql/postgres/094_persisted_sector_site_authorization.sql'),'utf8');
const migration095 = fs.readFileSync(path.join(root,'sql/postgres/095_supply_warehouse_site_binding.sql'),'utf8');
const migration096 = fs.readFileSync(path.join(root,'sql/postgres/096_sector_site_authorization_fk_indexes.sql'),'utf8');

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


test('PostgreSQL sector authorization index migration covers all new foreign keys and tenant grant identity', () => {
  assert.match(migration096,/UNIQUE \(organization_id,id\)/);
  for (const index of [
    'idx_organization_sector_assignments_created_by',
    'idx_organization_sector_site_assignments_created_by',
    'idx_organization_sector_site_assignments_org_site',
    'idx_membership_sector_site_grants_granted_by',
    'idx_membership_sector_site_grants_revoked_by',
    'idx_membership_sector_site_grants_org_sector',
    'idx_membership_sector_site_grants_org_sector_site',
    'idx_sc_warehouses_org_site'
  ]) assert.ok(migration096.includes(index), 'missing FK coverage index ' + index);
  assert.match(migration096,/CREATE INDEX IF NOT EXISTS/);
  assert.doesNotMatch(migration096,/ON public\.[a-z_]+\([^;]+\)\s+WHERE/i, 'FK coverage indexes must not be partial');
});


test('SQLite schema migration 37 indexes remain present after schema 39', () => {
  const db = openDb(':memory:');
  try {
    assert.equal(Number(db.prepare('PRAGMA user_version').get().user_version),CURRENT_SCHEMA_VERSION);
    const expected = [
      'uq_membership_sector_site_grants_org_id',
      'idx_organization_sector_assignments_created_by',
      'idx_organization_sector_site_assignments_created_by',
      'idx_organization_sector_site_assignments_org_site',
      'idx_membership_sector_site_grants_granted_by',
      'idx_membership_sector_site_grants_revoked_by',
      'idx_membership_sector_site_grants_org_sector',
      'idx_membership_sector_site_grants_org_sector_site',
      'idx_sc_warehouses_org_site'
    ];
    const present = new Set(db.prepare("SELECT name FROM sqlite_master WHERE type='index'").all().map(row => row.name));
    for (const name of expected) assert.ok(present.has(name), 'missing SQLite migration 37 index ' + name);
  } finally {
    db.close();
  }
});
