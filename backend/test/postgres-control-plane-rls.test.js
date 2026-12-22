'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const migration = fs.readFileSync(path.join(root, 'sql/postgres/053_control_plane_restrictive_tenant_guards.sql'), 'utf8');

test('control-plane policy migration separates permissive tenant access from restrictive tenant boundary', () => {
  for (const table of ['feature_flags', 'safe_mode_states', 'control_plane_runs']) {
    assert.match(migration, new RegExp(table));
  }


  assert.match(migration, /AS PERMISSIVE FOR ALL/i);
  assert.match(migration, /AS RESTRICTIVE FOR ALL/i);
  assert.match(migration, /opscore_tenant_permissive/);
  assert.match(migration, /opscore_tenant_boundary_guard/);
  assert.match(migration, /current_setting\(''app\.tenant_id'', true\)/);
  assert.match(migration, /ENABLE ROW LEVEL SECURITY/i);
  assert.match(migration, /FORCE ROW LEVEL SECURITY/i);
  assert.doesNotMatch(migration, /\b(?:INSERT|UPDATE|DELETE)\s+INTO\b/i);
});

test('migration runner enforces the restrictive control-plane policy postcondition', () => {
  const runner = fs.readFileSync(path.join(root, 'scripts/apply-postgres-migrations.js'), 'utf8');
  assert.match(runner, /control_plane_restrictive_policy_gap_count/);
  assert.match(runner, /opscore_tenant_boundary_guard/);
  assert.match(runner, /polpermissive/);
  assert.ok(runner.includes('row.using_expr===expectedExpr&&row.check_expr===expectedExpr'));
  assert.doesNotMatch(runner, /const normalize=value=>/);
  assert.match(runner, /control_plane_restrictive_policy_gap_count/);
});

test('live PostgreSQL RLS gate tests feature flags, safe mode state and control-plane run inserts', () => {
  const gate = fs.readFileSync(path.join(root, 'scripts/postgres-live-rls-gate.js'), 'utf8');
  assert.match(gate, /053_control_plane_restrictive_tenant_guards\.sql/);
  assert.match(gate, /control-plane-tenant-self-read/);
  assert.match(gate, /control-plane-cross-tenant-read-denied/);
  assert.match(gate, /control-plane-cross-tenant-insert-denied/);
  assert.ok(gate.includes("row.policy_roles === '{0}'"));
  assert.ok(gate.includes('rows.length === 2'));
  assert.ok(gate.includes("row.using_expr === expectedControlPlanePredicate"));
  assert.ok(gate.includes("row.check_expr === expectedControlPlanePredicate"));
  assert.ok(gate.includes('whitespaceLiteralProofCount'));
  assert.ok(gate.includes('DATABASE_SECURITY_PROOF_ACCEPTED_WHITESPACE_ALTERED_LITERAL'));
  assert.ok(gate.includes("require('../src/database-security-proof')"));
  assert.ok(gate.includes('controlPlaneCatalogProofSql'));
  assert.ok(gate.includes('CONTROL_PLANE_DATABASE_SECURITY_PROOF_DID_NOT_VALIDATE_ALL_TABLES'));
  assert.ok(gate.includes('DATABASE_SECURITY_PROOF_ACCEPTED_WRONG_POLICY_ROLE'));
  assert.ok(gate.includes('DATABASE_SECURITY_PROOF_ACCEPTED_WEAK_TENANT_PREDICATE'));
  const workflow = fs.readFileSync(path.resolve(root, '..', '.github/workflows/digital-twin-postgres-live.yml'), 'utf8');
  const caller = fs.readFileSync(path.resolve(root, '..', '.github/workflows/vercel-deploy.yml'), 'utf8');
  assert.match(workflow, /workflow_call:/);
  assert.doesNotMatch(workflow, /^\s+pull_request:/m);
  assert.match(caller, /postgres-acceptance:\s*\n\s+name: deploy-bound-postgres-18-acceptance\s*\n\s+if: >-\s*\n\s+\(github\.event_name == 'pull_request' && github\.base_ref == 'main'\)/);
  assert.match(caller, /uses: \.\/\.github\/workflows\/digital-twin-postgres-live\.yml/);
  assert.match(caller, /verify:\s*\n\s+name: vercel-contract-verify\s*\n\s+needs: \[source-verify, postgres-acceptance, mobile-scope, mobile-audit\]/);
  assert.match(caller, /MOBILE_SCOPE_RESULT:\s*\$\{\{\s*needs\.mobile-scope\.result\s*\}\}/);
  assert.match(caller, /MOBILE_CHANGED:\s*\$\{\{\s*needs\.mobile-scope\.outputs\.changed\s*\}\}/);
  assert.match(caller, /MOBILE_AUDIT_RESULT:\s*\$\{\{\s*needs\.mobile-audit\.result\s*\}\}/);
  assert.match(caller, /test "\$MOBILE_SCOPE_RESULT" = "success"/);
  assert.match(caller, /if \[ "\$MOBILE_CHANGED" = "true" \]; then[\s\S]*test "\$MOBILE_AUDIT_RESULT" = "success"/);
});
