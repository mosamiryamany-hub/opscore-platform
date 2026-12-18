'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..', '..');
const workflow = fs.readFileSync(path.join(root, '.github', 'workflows', 'production-migration.yml'), 'utf8');
const migration100 = fs.readFileSync(path.join(root, 'backend', 'sql', 'postgres', '100_repair_portal_notifications_rls.sql'), 'utf8');

function shellRunBlocks(source) {
  const lines = source.split(/\r?\n/);
  const blocks = [];
  let active = false;
  let indent = 0;
  let current = [];
  for (const line of lines) {
    if (/^\s+run:\s*\|/.test(line)) {
      if (active) blocks.push(current.join('\n'));
      active = true;
      indent = line.match(/^\s*/)[0].length;
      current = [];
      continue;
    }
    if (active && line.trim() && line.match(/^\s*/)[0].length <= indent) {
      blocks.push(current.join('\n'));
      active = false;
      current = [];
    }
    if (active) current.push(line);
  }
  if (active) blocks.push(current.join('\n'));
  return blocks;
}

test('production migration is manual, explicitly authorized and pinned to the approved Neon Primary identity', () => {
  assert.match(workflow, /workflow_dispatch:/);
  assert.match(workflow, /I_AUTHORIZE_PRIMARY_MIGRATION/);
  assert.match(workflow, /CONFIRM_PRIMARY_MIGRATION: \$\{\{ inputs\.confirm_primary_migration \}\}/);
  assert.match(workflow, /EXPECTED_PROJECT_ID: \$\{\{ inputs\.expected_project_id \}\}/);
  assert.match(workflow, /EXPECTED_BRANCH_ID: \$\{\{ inputs\.expected_branch_id \}\}/);
  assert.match(workflow, /EXPECTED_DATABASE: \$\{\{ inputs\.database \}\}/);
  assert.match(workflow, /test "\$EXPECTED_PROJECT_ID" = "summer-leaf-18448271"/);
  assert.match(workflow, /test "\$EXPECTED_BRANCH_ID" = "br-proud-salad-bcshhdap"/);
  assert.match(workflow, /test "\$EXPECTED_DATABASE" = "opscore_acceptance"/);
  assert.match(workflow, /environment: production-neon/);
});

test('untrusted workflow_dispatch values are never interpolated directly into shell scripts', () => {
  for (const block of shellRunBlocks(workflow)) {
    assert.doesNotMatch(block, /\$\{\{\s*inputs\./);
  }
  assert.match(workflow, /API="https:\/\/console\.neon\.tech\/api\/v2\/projects\/\$\{EXPECTED_PROJECT_ID\}"/);
  assert.match(workflow, /branch_id=\$\{EXPECTED_BRANCH_ID\}/);
  assert.match(workflow, /database_name=\$\{EXPECTED_DATABASE\}/);
});

test('production migration accepts only the known pending 099, repair 100, or empty migration set', () => {
  assert.match(workflow, /'099_customer_portal_shipment_notifications\.sql'\|'100_repair_portal_notifications_rls\.sql'\|''/);
  assert.match(workflow, /PRODUCTION_PENDING_SET_OK=/);
  assert.match(workflow, /UNEXPECTED_PRODUCTION_PENDING_SET/);
  assert.doesNotMatch(workflow, /PRODUCTION_PENDING_SET_088_098=EXACT/);
});

test('migrations 099 and 100 are checksum-verified and portal catalog/RLS postconditions are enforced', () => {
  assert.match(workflow, /need099=\['099_customer_portal_shipment_notifications\.sql'\]/);
  assert.match(workflow, /PRODUCTION_MIGRATION_099_LEDGER_MISMATCH/);
  assert.match(workflow, /PRODUCTION_MIGRATION_099_CATALOG_POSTCONDITION_FAILED/);
  assert.match(workflow, /need100=\['100_repair_portal_notifications_rls\.sql'\]/);
  assert.match(workflow, /PRODUCTION_MIGRATION_100_LEDGER_MISSING/);
  assert.match(workflow, /rows100\.length!==1/);
  assert.match(workflow, /PRODUCTION_MIGRATION_100_LEDGER_MISMATCH/);
  assert.match(workflow, /MIGRATION_LEDGER_100_VERIFIED/);
  assert.match(workflow, /migrations100:rows100/);
  assert.match(workflow, /customer_tenant_fk/);
  assert.match(workflow, /order_tenant_fk/);
  assert.match(workflow, /confrelid='public\.customers'::regclass/);
  assert.match(workflow, /confrelid='public\.sc_customer_orders'::regclass/);
  assert.match(workflow, /force_rls/);
  assert.match(workflow, /restrictive_tenant_guard/);
  assert.match(workflow, /runtime_delete/);
  assert.match(workflow, /MIGRATION_LEDGER_099_VERIFIED/);
  assert.match(workflow, /PRODUCTION_MIGRATION_099_EVIDENCE\.json/);
});

test('migration 100 repairs tenant composite foreign keys by catalog structure rather than truncated names', () => {
  assert.match(migration100, /confrelid='public\.customers'::regclass/);
  assert.match(migration100, /confrelid='public\.sc_customer_orders'::regclass/);
  assert.match(migration100, /convalidated/);
  assert.match(migration100, /confdeltype='c'/);
  assert.match(migration100, /sc_portal_notifications_customer_tenant_fkey/);
  assert.match(migration100, /sc_portal_notifications_order_tenant_fkey/);
});

test('schema-only migrations 099 and 100 do not rotate HMAC material or mutate Vercel environment values', () => {
  const guardedSteps = workflow.split(/\n      - name: /);
  const hmac = guardedSteps.find(step => step.startsWith('Seed production HMAC key'));
  const vercel = guardedSteps.find(step => step.startsWith('Publish HMAC env to Vercel production'));
  assert.ok(hmac);
  assert.ok(vercel);
  for (const step of [hmac, vercel]) {
    assert.match(step, /needs\.rehearse\.outputs\.pending != '099_customer_portal_shipment_notifications\.sql'/);
    assert.match(step, /needs\.rehearse\.outputs\.pending != '100_repair_portal_notifications_rls\.sql'/);
  }
});
