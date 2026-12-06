'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const migration = fs.readFileSync(
  path.join(root, 'sql/postgres/082_revoke_public_execute_on_app_functions.sql'),
  'utf8'
);

test('migration 082 removes PUBLIC EXECUTE only from application-owned routines', () => {
  assert.match(migration, /MIGRATION_082_UNAUTHORIZED_ROLE/);
  assert.match(migration, /ALTER DEFAULT PRIVILEGES FOR ROLE neondb_owner\s+REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC/s);
  assert.match(migration, /ALTER DEFAULT PRIVILEGES FOR ROLE opscore_auth_definer\s+REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC/s);
  assert.match(migration, /n\.nspname IN \('public', 'opscore_security'\)/);
  assert.match(migration, /r\.rolname = 'neondb_owner'/);
  assert.match(migration, /REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC/);
  assert.match(migration, /MIGRATION_082_PUBLIC_EXECUTE_REMAINS/);
  assert.doesNotMatch(migration, /GRANT\s+EXECUTE\s+ON\s+FUNCTION[^;]*TO\s+PUBLIC/i);
  assert.doesNotMatch(migration, /ALTER\s+ROLE|CREATE\s+ROLE|DROP\s+ROLE/i);
});

test('migration 082 does not alter extension-owned routines or grant runtime-wide privileges', () => {
  assert.doesNotMatch(migration, /CREATE\s+EXTENSION|DROP\s+EXTENSION/i);
  assert.doesNotMatch(migration, /GRANT\s+.*TO\s+opscore_runtime/i);
  assert.doesNotMatch(migration, /REVOKE\s+.*FROM\s+opscore_runtime/i);
});
