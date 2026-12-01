'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

// Migration 078 is the single source of truth for the SECURITY DEFINER contract:
// the ordered search_path of every definer function plus its explicit EXECUTE allowlist.
// These assertions fail if a later edit loosens the migration instead of the contract.
const sqlPath = path.join(__dirname, '..', 'sql', 'postgres', '078_security_definer_execute_and_search_path_closure.sql');
const sql = fs.readFileSync(sqlPath, 'utf8');

const ROW =
  /\('(opscore_security|public)',\s*'([a-z0-9_]+)',\s*'([^']+)',\s*ARRAY\[([^\]]*)\],\s*(true|false)\)/g;

function parseAllowlist(text) {
  const rows = [];
  let match;
  while ((match = ROW.exec(text)) !== null) {
    rows.push({
      schema: match[1],
      fn: match[2],
      searchPath: match[3].split(',').map(part => part.trim()),
      roles: match[4].split(',').map(part => part.trim().replace(/^'|'$/g, '')).filter(Boolean),
      rowSecurityOff: match[5] === 'true'
    });
  }
  return rows;
}

const rows = parseAllowlist(sql);
const byFn = new Map(rows.map(row => [`${row.schema}.${row.fn}`, row]));

test('migration 078 classifies every SECURITY DEFINER function exactly once', () => {
  assert.equal(rows.length, 14, `allowlist must cover exactly the 14 SECURITY DEFINER functions, parsed ${rows.length}`);
  const keys = rows.map(row => `${row.schema}.${row.fn}`);
  assert.equal(new Set(keys).size, keys.length, 'allowlist must not contain duplicate function rows');
  for (const required of [
    'opscore_security.verified_tenant_context',
    'opscore_security.verified_rls_context',
    'opscore_security.spatial_features_in_viewport',
    'public.opscore_is_privileged',
    'public.opscore_resolve_login_candidate',
    'public.opscore_list_memberships_for_user',
    'public.opscore_resolve_session_by_token_hash',
    'public.opscore_revoke_session_by_token_hash',
    'public.opscore_count_users',
    'public.opscore_resolve_oidc_identity',
    'public.opscore_create_password_reset_token',
    'public.opscore_validate_password_reset_token',
    'public.opscore_consume_password_reset_token',
    'public.opscore_attest_migration_056'
  ]) {
    assert.ok(byFn.has(required), `allowlist is missing ${required}`);
  }
});

test('every allowlisted search_path is catalog-first and pg_temp-last', () => {
  for (const row of rows) {
    const label = `${row.schema}.${row.fn}`;
    assert.equal(row.searchPath[0], 'pg_catalog', `${label} must resolve catalogs first`);
    assert.equal(row.searchPath.at(-1), 'pg_temp', `${label} must place pg_temp last`);
    const publicIndex = row.searchPath.indexOf('public');
    if (publicIndex !== -1) {
      assert.ok(publicIndex > 0 && publicIndex < row.searchPath.length - 1, `${label} places public out of order`);
    }
  }
});

test('signed-context verifiers never resolve unqualified names through public', () => {
  for (const name of ['verified_tenant_context', 'verified_rls_context']) {
    const row = byFn.get(`opscore_security.${name}`);
    assert.deepEqual(
      row.searchPath,
      ['pg_catalog', 'opscore_security', 'pg_temp'],
      `${name} must not inherit public, matching migrations 066 and 071`
    );
    assert.equal(row.rowSecurityOff, false, `${name} must not pin row_security`);
  }
});

test('spatial viewport keeps the PostgreSQL 18 contract it was created with', () => {
  const row = byFn.get('opscore_security.spatial_features_in_viewport');
  assert.deepEqual(
    row.searchPath,
    ['pg_catalog', 'public', 'opscore_security', 'pg_temp'],
    'PostGIS objects live in public and must stay resolvable ahead of opscore_security'
  );
  assert.equal(row.rowSecurityOff, true, 'spatial viewport query must pin row_security = off');
  assert.deepEqual(row.roles, ['opscore_runtime'], 'only the tenant runtime role may read the viewport');
});

test('attestation function keeps row_security = off and is runtime-only', () => {
  const row = byFn.get('public.opscore_attest_migration_056');
  assert.deepEqual(row.searchPath, ['pg_catalog', 'public', 'pg_temp']);
  assert.equal(row.rowSecurityOff, true);
  assert.deepEqual(row.roles, ['opscore_runtime']);
});

test('no blanket grant survives and every grant is role-scoped', () => {
  assert.ok(!/GRANT\s+EXECUTE\s+ON\s+ALL\s+FUNCTIONS/i.test(sql), 'blanket function grants are forbidden');
  assert.ok(!/TO\s+opscore_runtime\s*,\s*opscore_app/i.test(sql), 'roles must be granted per row, not in bulk');
  for (const row of rows) {
    assert.ok(
      row.roles.every(role => /^opscore_(runtime|app|worker|auth_definer)$/.test(role)),
      `${row.schema}.${row.fn} grants an unexpected role: ${row.roles.join(', ')}`
    );
    assert.equal(row.roles.includes('public'), false, 'PUBLIC must never be allowlisted');
  }
});

test('privileged definer helpers stay off roles that never call them', () => {
  const reset = byFn.get('public.opscore_create_password_reset_token');
  assert.equal(reset.roles.includes('opscore_worker'), false, 'workers must not mint password reset tokens');

  const verifier = byFn.get('opscore_security.verified_rls_context');
  assert.deepEqual(verifier.roles, ['opscore_runtime', 'opscore_worker', 'opscore_auth_definer'],
    'the 075 definer body executes the verifier as its owner, so the owner stays allowlisted');
  assert.equal(verifier.roles.includes('opscore_app'), false, 'the legacy app role keeps no verifier access');
});

test('the migration never revokes from the function owner', () => {
  // SECURITY DEFINER bodies execute with the owner's privileges; stripping the owner
  // fails closed at runtime with "permission denied for function ...".
  assert.match(sql, /r\.rolname <> fn\.owner_role/, 'strip loop must skip the owner');
  assert.match(sql, /role_name <> fn\.owner_role/, 'allowlist audit must skip the owner');
  assert.match(sql, /JOIN pg_catalog\.pg_roles owner_role ON owner_role\.oid = p\.proowner/,
    'owner must be resolved from pg_proc.proowner');
});
