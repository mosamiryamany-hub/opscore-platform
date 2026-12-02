'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('071 re-enters neondb_owner after RESET ROLE before public helper REPLACE', () => {
  const sql = fs.readFileSync(
    path.join(__dirname, '../sql/postgres/071_signed_rls_context_all_access_modes.sql'),
    'utf8'
  );
  // Definer body must run as opscore_auth_definer then leave that role.
  assert.match(sql, /SET LOCAL ROLE opscore_auth_definer/);
  assert.match(sql, /RESET ROLE/);
  // Critical self-hosted closure: migrator is not owner of public helpers.
  const idxReset = sql.lastIndexOf('RESET ROLE');
  const after = sql.slice(idxReset);
  assert.match(after, /SET LOCAL ROLE neondb_owner/);
  const idxOwner = after.indexOf('SET LOCAL ROLE neondb_owner');
  const idxCreate = after.indexOf('CREATE OR REPLACE FUNCTION public.opscore_current_tenant');
  assert.ok(idxOwner >= 0 && idxCreate > idxOwner, 'owner reassert must precede public.opscore_current_tenant REPLACE');
});
