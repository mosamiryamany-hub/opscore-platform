'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const PG = path.join(__dirname, '..', 'sql', 'postgres');
const SQ = path.join(__dirname, '..', 'sql', 'sqlite');
const pg092 = fs.readFileSync(path.join(PG, '092_supply_chain_force_rls_all.sql'), 'utf8');
const sq092 = fs.readFileSync(path.join(SQ, '092_supply_chain_force_rls_all.sql'), 'utf8');

test('092 has a file in both engines so numbering stays contiguous', () => {
  assert.ok(pg092.length > 100);
  assert.ok(sq092.length > 20);
});

test('092 sweeps every sc_ table that carries organization_id', () => {
  assert.match(pg092, /relname LIKE 'sc\\_%'/);
  assert.match(pg092, /attname = 'organization_id'/);
});

test('092 enables AND forces RLS, never only one of them', () => {
  assert.match(pg092, /ENABLE ROW LEVEL SECURITY/);
  assert.match(pg092, /FORCE ROW LEVEL SECURITY/);
});

test('092 installs a permissive tenant policy plus a restrictive boundary guard', () => {
  assert.match(pg092, /opscore_tenant_isolation/);
  assert.match(pg092, /AS RESTRICTIVE/);
  assert.match(pg092, /opscore_current_tenant\(\)/);
});

test('092 revokes PUBLIC privileges on every swept table', () => {
  assert.match(pg092, /REVOKE ALL PRIVILEGES ON TABLE public\.%I FROM PUBLIC/);
});

test('092 is idempotent: policy creation guarded by pg_policies lookup', () => {
  assert.match(pg092, /IF NOT EXISTS \(SELECT 1 FROM pg_catalog\.pg_policies/);
});
