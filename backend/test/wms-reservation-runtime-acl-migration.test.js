'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const migration = fs.readFileSync(
  path.join(__dirname, '..', 'sql', 'postgres', '125_wms_reservation_runtime_acl_reconciliation.sql'),
  'utf8'
);

test('migration 125 reconciles WMS reservation ownership and effective runtime ACL', () => {
  assert.match(migration, /ALTER TABLE public\.sc_stock_reservations OWNER TO neondb_owner/);
  assert.match(migration, /REVOKE ALL PRIVILEGES ON TABLE public\.sc_stock_reservations FROM PUBLIC/);
  assert.match(migration, /REVOKE ALL PRIVILEGES ON TABLE public\.sc_stock_reservations FROM opscore_runtime/);
  assert.match(migration, /GRANT SELECT, INSERT, UPDATE ON TABLE public\.sc_stock_reservations TO opscore_runtime/);
  assert.match(migration, /has_table_privilege\('opscore_runtime','public\.sc_stock_reservations','DELETE'\)/);
  assert.match(migration, /WMS_RESERVATION_RUNTIME_PRIVILEGES_INVALID/);
  assert.doesNotMatch(migration, /GRANT[^;]*DELETE[^;]*opscore_runtime/i);
});
