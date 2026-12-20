'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const sql = fs.readFileSync(path.resolve(__dirname, '../sql/postgres/121_privacy_purge_receipt_runtime_grant.sql'), 'utf8');
test('PostgreSQL privacy purge receipts grant runtime INSERT while retaining forced tenant RLS', () => {
  assert.match(sql, /GRANT INSERT ON TABLE public\.privacy_purge_runs TO opscore_runtime/i);
  assert.match(sql, /relrowsecurity/);
  assert.match(sql, /relforcerowsecurity/);
  assert.match(sql, /opscore_current_tenant/);
  assert.match(sql, /SELECT EXISTS/);
  assert.match(sql, /policy_valid IS DISTINCT FROM true/);
  assert.match(sql, /'public'=ANY\(roles\) OR 'opscore_runtime'=ANY\(roles\)/);
  assert.match(sql, /has_table_privilege\('opscore_runtime','public\.privacy_purge_runs','INSERT'\)/);
  assert.match(sql, /PRIVACY_PURGE_RECEIPT_TENANT_RLS_OR_GRANT_VERIFY_FAILED/);
  assert.match(sql, /BEGIN;/);
  assert.match(sql, /COMMIT;/);
});
