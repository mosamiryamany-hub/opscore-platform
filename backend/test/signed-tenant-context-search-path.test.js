'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const migrationDir = path.join(__dirname, '../sql/postgres');

function read(name) {
  return fs.readFileSync(path.join(migrationDir, name), 'utf8');
}

test('signed tenant verifier explicitly places pg_temp last after trusted schemas', () => {
  const initial = read('063_signed_tenant_context_verifier.sql');
  const hardening = read('066_signed_tenant_context_verifier_search_path_hardening.sql');
  assert.match(initial, /SECURITY DEFINER[\s\S]*?SET search_path TO pg_catalog, opscore_security/);
  assert.match(
    hardening,
    /ALTER FUNCTION opscore_security\.verified_tenant_context\(\)[\s\S]*?SET search_path TO pg_catalog, opscore_security, pg_temp/
  );
  assert.match(hardening, /OPSC_SIGNED_CONTEXT_VERIFIER_OWNER_OR_MODE_INVALID/);
  assert.match(hardening, /OPSC_SIGNED_CONTEXT_VERIFIER_SEARCH_PATH_HARDENING_FAILED/);
});

test('signed context privileged routing helper keeps pg_temp last', () => {
  const routing = read('064_signed_tenant_context_work_orders_routing.sql');
  assert.match(routing, /SECURITY DEFINER[\s\S]*?SET search_path TO pg_catalog, public, pg_temp/);
});

test('search-path hardening preserves runtime verifier access and HMAC key secrecy', () => {
  const hardening = read('066_signed_tenant_context_verifier_search_path_hardening.sql');
  assert.match(hardening, /has_function_privilege\([\s\S]*?'opscore_runtime'[\s\S]*?'EXECUTE'/);
  assert.match(hardening, /OPSC_SIGNED_CONTEXT_PUBLIC_EXECUTE_REMAINS/);
  assert.match(hardening, /OPSC_SIGNED_CONTEXT_RUNTIME_CAN_READ_HMAC_KEYS/);
});

test('migration 063 pins schema, HMAC table, and verifier function to the dedicated non-login definer', () => {
  const initial = read('063_signed_tenant_context_verifier.sql');
  assert.match(initial, /rolname\s*=\s*'opscore_auth_definer'[\s\S]*?rolbypassrls[\s\S]*?NOT rolsuper[\s\S]*?NOT rolcanlogin/);
  assert.match(initial, /ALTER SCHEMA opscore_security OWNER TO %I/);
  assert.match(initial, /ALTER TABLE opscore_security\.context_hmac_keys OWNER TO %I/);
  assert.match(initial, /ALTER FUNCTION opscore_security\.verified_tenant_context\(\) OWNER TO %I/);
  assert.match(initial, /REVOKE ALL PRIVILEGES ON TABLE opscore_security\.context_hmac_keys FROM PUBLIC/);
  assert.match(initial, /REVOKE ALL PRIVILEGES ON TABLE opscore_security\.context_hmac_keys FROM opscore_runtime/);
  assert.match(initial, /runtime_key_read IS NOT FALSE/);
  assert.match(initial, /public_execute IS NOT FALSE/);
  assert.match(initial, /runtime_schema_create IS NOT FALSE/);
});
