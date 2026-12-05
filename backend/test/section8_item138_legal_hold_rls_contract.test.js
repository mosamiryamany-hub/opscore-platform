'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { parseMigrationFilename, compareMigrationFilenames } = require('../src/postgres-migration-plan');

const root = path.resolve(__dirname, '..');

test('Section 8 item 138 has a forward signed-RLS migration after table creation', () => {
  const tableMigration = '081_attachment_legal_holds.sql';
  const rlsMigration = '081a_attachment_legal_holds_signed_rls.sql';
  const parsed = parseMigrationFilename(rlsMigration);
  assert.deepEqual(parsed, { filename: rlsMigration, number: 81, suffix: 'a' });
  assert.ok(compareMigrationFilenames(tableMigration, rlsMigration) < 0);
  assert.ok(compareMigrationFilenames(rlsMigration, '082_transaction_only_signed_rls_context.sql') < 0);

  const sql = fs.readFileSync(path.join(root, 'sql', 'postgres', rlsMigration), 'utf8');
  assert.match(sql, /ALTER TABLE public\.attachment_legal_holds ENABLE ROW LEVEL SECURITY/);
  assert.match(sql, /ALTER TABLE public\.attachment_legal_holds FORCE ROW LEVEL SECURITY/);
  assert.match(sql, /USING \(organization_id::text = public\.opscore_current_tenant\(\)\)/);
  assert.match(sql, /WITH CHECK \(organization_id::text = public\.opscore_current_tenant\(\)\)/);
  assert.match(sql, /AS RESTRICTIVE/);
  assert.match(sql, /pg_get_functiondef/);
  assert.match(sql, /verified_rls_context/);
  assert.doesNotMatch(sql, /current_setting\s*\(\s*'app\.tenant_id'/i);
});

test('Section 8 item 138 is present in both canonical hierarchy RLS passes', () => {
  const rls = fs.readFileSync(path.join(root, 'db', 'postgresql_hierarchy_rls.sql'), 'utf8');
  const matches = rls.match(/'attachment_legal_holds'/g) || [];
  assert.equal(matches.length, 2, 'table must be enabled/forced and receive both hierarchy policy passes');
});

test('Section 8 item 138 has real tenant A/B PostgreSQL acceptance coverage', () => {
  const live = fs.readFileSync(path.join(root, 'test', 'postgres-tenant-rls-live-isolation.test.js'), 'utf8');
  assert.match(live, /attachment legal holds enforce the signed tenant boundary on the real table/);
  assert.match(live, /Tenant B must not read Tenant A legal holds/);
  assert.match(live, /Tenant A must not read Tenant B legal holds/);
  assert.match(live, /Tenant B must not create a legal hold owned by Tenant A/);
  assert.match(live, /bindSignedRlsSessionContext/);
  assert.match(live, /accessMode: 'system'/);
  assert.match(live, /Disposable signed-RLS HMAC key must be provisioned/);
});
