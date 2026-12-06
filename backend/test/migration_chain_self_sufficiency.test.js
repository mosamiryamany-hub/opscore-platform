'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..', 'sql', 'postgres');

test('046 creates schema_migrations when missing and does not grant policy TO neondb_owner', () => {
  const sql = fs.readFileSync(path.join(ROOT, '046_migration_ledger_access_lockdown.sql'), 'utf8');
  assert.match(sql, /CREATE TABLE public\.schema_migrations/);
  assert.doesNotMatch(sql, /TO\s+neondb_owner\b/);
  assert.match(sql, /session_user/);
});

test('049/059 default privileges use session_user not hard-coded neondb_owner role target', () => {
  const s049 = fs.readFileSync(path.join(ROOT, '049_app_role_table_privileges.sql'), 'utf8');
  const s059 = fs.readFileSync(path.join(ROOT, '059_runtime_system_table_policy_and_privilege_alignment.sql'), 'utf8');
  assert.doesNotMatch(s049, /FOR ROLE neondb_owner/);
  assert.doesNotMatch(s059, /FOR ROLE neondb_owner/);
  assert.match(s049, /session_user/);
  assert.match(s059, /session_user/);
});

test('item146 commercial outbox test remains on Store and passes import path', () => {
  const t = fs.readFileSync(path.join(__dirname, 'outbox_commercial_events.test.js'), 'utf8');
  assert.match(t, /require\('\.\.\/src\/store'\)/);
  assert.match(t, /integration_outbox/);
});
