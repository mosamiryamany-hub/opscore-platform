'use strict';

// Regression guard: the self-hosted migrator role contract must be identical in the
// init script, in migration 078, and in the CI acceptance assertion. A previous
// divergence (CI requiring BYPASSRLS + INHERIT while the init script provisioned
// NOBYPASSRLS + NOINHERIT) left the acceptance gate red on a healthy stack.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const backendRoot = path.resolve(__dirname, '..');
const repoRoot = path.resolve(backendRoot, '..');

const readBackend = (rel) => fs.readFileSync(path.join(backendRoot, rel), 'utf8');
const readRepo = (rel) => fs.readFileSync(path.join(repoRoot, rel), 'utf8');

const INIT_SCRIPT = readBackend('docker/postgres-init/10-opscore-roles.sh');
const MIGRATION_078 = readBackend('sql/postgres/078_security_definer_execute_and_search_path_closure.sql');
const CI_WORKFLOW = readRepo('.github/workflows/opscore-ci.yml');

function ciAcceptanceBlock() {
  const marker = 'SELF_HOSTED_MIGRATOR_ROLE_INVALID';
  const at = CI_WORKFLOW.indexOf(marker);
  assert.notEqual(at, -1, 'CI must assert the self-hosted migrator role contract');
  return CI_WORKFLOW.slice(Math.max(0, at - 5000), at + 5000);
}

test('init script provisions opscore_migrator as LOGIN NOBYPASSRLS NOINHERIT without CREATEDB/CREATEROLE', () => {
  const contract = /(CREATE|ALTER) ROLE opscore_migrator LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS NOINHERIT PASSWORD %L/g;
  assert.equal((INIT_SCRIPT.match(contract) || []).length, 2, 'both the CREATE and ALTER branches must pin the same attributes');
});

test('init script grants owner membership with INHERIT FALSE and SET TRUE', () => {
  assert.match(INIT_SCRIPT, /GRANT neondb_owner TO opscore_migrator WITH INHERIT FALSE, SET TRUE/);
});

test('CI migrator predicate requires NOBYPASSRLS and NOINHERIT', () => {
  const block = ciAcceptanceBlock();
  assert.match(block, /SELECT rolcanlogin AND NOT rolsuper AND NOT rolbypassrls AND NOT rolinherit[\s\S]{0,160}rolname='opscore_migrator'/);
  assert.doesNotMatch(block, /rolbypassrls AND rolinherit/, 'CI must not require BYPASSRLS + INHERIT for the migrator');
});

test('CI asserts the owner membership options explicitly (inherit_option false, set_option true)', () => {
  const block = ciAcceptanceBlock();
  assert.match(block, /pg_auth_members/);
  assert.match(block, /inherit_option IS FALSE/);
  assert.match(block, /set_option IS TRUE/);
  assert.match(block, /SELF_HOSTED_MIGRATOR_OWNER_MEMBERSHIP_OPTIONS_INVALID/);
});

test('CI keeps runtime and worker roles RLS-bound', () => {
  const block = ciAcceptanceBlock();
  assert.match(block, /rolcanlogin AND NOT rolsuper AND NOT rolbypassrls[\s\S]{0,120}rolname='opscore_runtime'/);
  assert.match(block, /rolcanlogin AND NOT rolsuper AND NOT rolbypassrls[\s\S]{0,120}rolname='opscore_worker'/);
});

test('the neondb_owner contract is not weakened to satisfy the gate', () => {
  const block = ciAcceptanceBlock();
  assert.match(block, /NOT rolcanlogin AND NOT rolsuper AND rolbypassrls/);
  assert.match(block, /rolcreatedb AND rolcreaterole[\s\S]{0,80}rolname='neondb_owner'/);
  assert.match(INIT_SCRIPT, /CREATE ROLE neondb_owner NOLOGIN NOSUPERUSER NOCREATEDB CREATEROLE BYPASSRLS INHERIT/);
});

test('migration 078 enforces the same membership boundary as the init script', () => {
  assert.match(MIGRATION_078, /inherit_option IS FALSE/);
  assert.match(MIGRATION_078, /set_option IS TRUE/);
  assert.match(MIGRATION_078, /GRANT neondb_owner TO opscore_migrator WITH INHERIT FALSE, SET TRUE/);
});
