'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const migration = fs.readFileSync(
  path.join(__dirname, '..', 'sql', 'postgres', '128_auth_login_throttle_repair.sql'),
  'utf8'
);
const server = fs.readFileSync(path.join(__dirname, '..', 'src', 'server.js'), 'utf8');

test('migration 128 restores the canonical login throttle table and index', () => {
  assert.match(migration, /CREATE TABLE IF NOT EXISTS public\.login_throttle/);
  for (const column of ['throttle_key TEXT PRIMARY KEY', 'window_start BIGINT NOT NULL', 'attempts INTEGER NOT NULL', 'locked_until BIGINT NOT NULL', 'updated_at TIMESTAMPTZ NOT NULL']) {
    assert.ok(migration.includes(column), 'missing canonical column: ' + column);
  }
  assert.match(migration, /CREATE INDEX IF NOT EXISTS idx_login_throttle_updated/);
});

test('migration 128 keeps the system throttle table scoped to the runtime role', () => {
  assert.match(migration, /ALTER TABLE public\.login_throttle ENABLE ROW LEVEL SECURITY/);
  assert.match(migration, /ALTER TABLE public\.login_throttle FORCE ROW LEVEL SECURITY/);
  assert.match(migration, /CREATE POLICY opscore_system_table_guard[\s\S]*TO opscore_runtime/);
  assert.match(migration, /GRANT SELECT, INSERT, UPDATE, DELETE[\s\S]*TO opscore_runtime/);
  assert.match(migration, /REVOKE ALL PRIVILEGES ON TABLE public\.login_throttle FROM PUBLIC/);
});

test('OTP config probes actual auth tables instead of accepting a prepare() function', () => {
  assert.match(server, /to_regclass\('public\.login_throttle'\)/);
  assert.match(server, /to_regclass\('public\.email_login_otps'\)/);
  assert.match(server, /to_regclass\('public\.email_login_otp_rate'\)/);
  assert.match(server, /store\.db\.engine \|\| store\.databaseEngineResolved/);
  assert.doesNotMatch(server, /Boolean\(process\.env\.OPSC_DATABASE_URL \|\| process\.env\.DATABASE_URL\)/);
});
