'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..', '..');
const workflow = fs.readFileSync(path.join(root, '.github', 'workflows', 'production-migration.yml'), 'utf8');

test('production migration is manual, explicitly authorized and pinned to the approved Neon Primary identity', () => {
  assert.match(workflow, /workflow_dispatch:/);
  assert.match(workflow, /I_AUTHORIZE_PRIMARY_MIGRATION/);
  assert.match(workflow, /test "\$\{\{ inputs\.expected_project_id \}\}" = "summer-leaf-18448271"/);
  assert.match(workflow, /test "\$\{\{ inputs\.expected_branch_id \}\}" = "br-proud-salad-bcshhdap"/);
  assert.match(workflow, /test "\$\{\{ inputs\.database \}\}" = "opscore_acceptance"/);
  assert.match(workflow, /environment: production-neon/);
});

test('production migration accepts only the currently pending shipment-notification migration', () => {
  assert.match(workflow, /expected='099_customer_portal_shipment_notifications\.sql'/);
  assert.match(workflow, /PRODUCTION_PENDING_SET_099=EXACT/);
  assert.doesNotMatch(workflow, /PRODUCTION_PENDING_SET_088_098=EXACT/);
});

test('migration 099 is checksum-verified and included in the uploaded evidence artifact', () => {
  assert.match(workflow, /need099=\['099_customer_portal_shipment_notifications\.sql'\]/);
  assert.match(workflow, /PRODUCTION_MIGRATION_099_LEDGER_MISMATCH/);
  assert.match(workflow, /PRODUCTION_MIGRATION_099_CATALOG_POSTCONDITION_FAILED/);
  assert.match(workflow, /force_rls/);
  assert.match(workflow, /restrictive_tenant_guard/);
  assert.match(workflow, /runtime_delete/);
  assert.match(workflow, /MIGRATION_LEDGER_099_VERIFIED/);
  assert.match(workflow, /PRODUCTION_MIGRATION_099_EVIDENCE\.json/);
});

test('migration 099 does not rotate HMAC material or mutate Vercel environment values', () => {
  assert.match(workflow, /if: needs\.rehearse\.outputs\.pending != '099_customer_portal_shipment_notifications\.sql'/);
});
