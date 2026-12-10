'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const gate = require('../scripts/privilege-review-gate');

const hasDb = Boolean(process.env.DATABASE_URL);

test('item26: the PUBLIC-EXECUTE detector inspects acl, not just NOT NULL', () => {
  assert.match(gate.SQL.publicExec, /n\.nspname IN \('public','opscore_security'\)/, 'must inspect both application schemas');
  assert.match(gate.SQL.publicExec, /r\.rolname='neondb_owner'/, 'must scope the audit to the application owner, not extensions');
  assert.match(gate.SQL.publicExec, /aclexplode\(COALESCE\(p\.proacl, acldefault\('f', p\.proowner\)\)\)/, 'must evaluate effective default ACLs');
  assert.match(gate.SQL.publicExec, /acl\.grantee = 0/);
  assert.match(gate.SQL.publicExec, /privilege_type = 'EXECUTE'/);
  assert.match(gate.SQL.publicExec, /pg_proc/);
});

test('item26: the report renders a verdict per check and lists offenders', () => {
  const clean = gate.report({ functionsTotal: 833, publicExecutable: [], schemasWritableByAppRoles: [], defaultAclPublicGrants: 0, ok: true });
  assert.match(clean, /\| 833 \|/);
  assert.match(clean, /Executable by `PUBLIC` \| 0 \| PASS/);
  assert.match(clean, /Schemas where app roles hold CREATE \| 0 \| PASS/);
  const dirty = gate.report({ functionsTotal: 3, publicExecutable: [{ fn: 'public.bad()', owner: 'owner' }], schemasWritableByAppRoles: [{ schema: 'public' }], defaultAclPublicGrants: 1, ok: false });
  assert.match(dirty, /Executable by `PUBLIC` \| 1 \| FAIL/);
  assert.match(dirty, /- `public\.bad\(\)`/);
  assert.match(dirty, /- `public`/);
});

test('item26: gate mirrors the scoped PUBLIC revocation migration', () => {
  const migration = fs.readFileSync(path.join(root, 'sql/postgres/082_revoke_public_execute_on_app_functions.sql'), 'utf8');
  assert.match(migration, /REVOKE EXECUTE ON FUNCTION/);
  assert.match(migration, /FROM PUBLIC/);
  assert.match(migration, /opscore_security/);
  assert.match(migration, /neondb_owner/);
});

test('item26: live catalog has zero PUBLIC-executable functions', { skip: !hasDb ? 'DATABASE_URL not set' : false }, async () => {
  const r = await gate.review();
  assert.ok(r.functionsTotal > 0, 'a migrated database must contain functions');
  assert.deepEqual(r.publicExecutable, [], 'PUBLIC must hold EXECUTE on no application function');
  assert.deepEqual(r.schemasWritableByAppRoles, [], 'no app role may CREATE in a non-system schema');
});
