'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const migration = fs.readFileSync(
  path.join(__dirname, '../sql/postgres/083_transaction_only_signed_rls_context.sql'),
  'utf8'
);

test('migration 083 replaces the verifier with transaction-only signed context', () => {
  assert.match(migration, /^-- 083:/);
  assert.match(migration, /BEGIN;/);
  assert.match(migration, /COMMIT;/);
  assert.match(migration, /SET LOCAL ROLE opscore_auth_definer/);
  assert.match(migration, /pg_current_xact_id\(\)::text/);
  assert.match(migration, /claims->>'binding_scope'\s+IS DISTINCT FROM expected_scope/);
  assert.match(migration, /expected_scope\s*:=\s*'transaction'/);
  assert.match(migration, /transaction_id_claim\s+IS DISTINCT FROM pg_catalog\.pg_current_xact_id\(\)::text/);
  assert.match(migration, /REVOKE ALL PRIVILEGES ON FUNCTION opscore_security\.verified_rls_context\(\) FROM PUBLIC/);
  assert.match(migration, /GRANT EXECUTE ON FUNCTION opscore_security\.verified_rls_context\(\) TO opscore_runtime/);
  assert.doesNotMatch(migration, /backend_session/);
  assert.doesNotMatch(migration, /set_config\([^\n]*,\s*false\)/i);
});

test('migration 083 fails closed when the transaction identity or dedicated definer is invalid', () => {
  assert.match(migration, /OPSC_SIGNED_CONTEXT_VERIFIER_MISSING/);
  assert.match(migration, /OPSC_SIGNED_CONTEXT_DEDICATED_DEFINER_REQUIRED/);
  assert.match(migration, /transaction_id_claim IS DISTINCT FROM pg_catalog\.pg_current_xact_id\(\)::text/);
  assert.match(migration, /WHEN OTHERS THEN\s+RETURN NULL/);
});
