'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..', 'sql', 'postgres');

test('083 creates schema_migrations when missing and binds apply-role policy without rewriting 046', () => {
  const sql = fs.readFileSync(path.join(ROOT, '083_migration_ledger_portable_owner_and_create.sql'), 'utf8');
  assert.match(sql, /CREATE TABLE public\.schema_migrations/);
  assert.match(sql, /session_user/);
  assert.match(sql, /opscore_schema_migrations_apply_role/);
  assert.doesNotMatch(sql, /TO\s+neondb_owner\b/);
});

test('historical 046 still documents original owner lockdown contract', () => {
  const sql = fs.readFileSync(path.join(ROOT, '046_migration_ledger_access_lockdown.sql'), 'utf8');
  assert.match(sql, /schema_migrations is required/);
});

test('item146 commercial outbox test remains on Store path', () => {
  const t = fs.readFileSync(path.join(__dirname, 'outbox_commercial_events.test.js'), 'utf8');
  assert.match(t, /require\('\.\.\/src\/store'\)/);
});
