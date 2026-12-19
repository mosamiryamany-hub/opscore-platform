'use strict';

const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const assert = require('node:assert/strict');

const workflow = fs.readFileSync(
  path.resolve(__dirname, '../../.github/workflows/production-migration.yml'),
  'utf8'
);

const pending105to116 = [
  '105_wms_cycle_counts.sql',
  '106_customer_support_cases.sql',
  '107_commerce_order_invoice_link.sql',
  '108_portal_order_idempotency.sql',
  '109_order_packing.sql',
  '110_order_pick_confirmation.sql',
  '111_order_cancellation_requests.sql',
  '112_portal_notification_preferences.sql',
  '113_portal_documents.sql',
  '114_cycle_count_lot_serial_detail.sql',
  '115_invoice_payment_system_actor.sql',
  '116_payment_reconciliation_system_actor.sql'
];

const pins105to116 = [
  ['105_wms_cycle_counts.sql','ad628bfeb23f38d1a4cfd69f10f61c8c062f1b8e465b5ef297b807975199c136'],
  ['106_customer_support_cases.sql','196332211881e7b96b123c6b3cfddceac2d08d623bc2659e33e4efbde69394fc'],
  ['107_commerce_order_invoice_link.sql','1ac7652838506c5323b4e7ed7bcdd298f9f7a7ac916e38e0fe5f632149949486'],
  ['108_portal_order_idempotency.sql','7093375b75fb1b228fe35f72376714f60b082e4411ace3330f6b37927f58dbdc'],
  ['109_order_packing.sql','5bfa39d82bb42000c43412c80e0df4f92bbbfb1a420628cc124dfcb341ec7aa7'],
  ['110_order_pick_confirmation.sql','1681ab768ef92ee9d1dfdf2d881aafd453e5aebbcc7380893571acab75b42a7c'],
  ['111_order_cancellation_requests.sql','652cb465bdeee351c98b378b92bfe040c65299918e69009c91c379d1cb6fadbb'],
  ['112_portal_notification_preferences.sql','5e6b1acb59a06cd951fad29185e3c500c2a10a3f686910f62e6efeb5bfc2fa66'],
  ['113_portal_documents.sql','99f27a35ab263f2edf91b7fd06cc13183f95149f1a297dc5b8cfa27431208f19'],
  ['114_cycle_count_lot_serial_detail.sql','5f690b938297680dda90d29b27c1d490bb02ff2ceade8ad35ab1fda6e5a5d691'],
  ['115_invoice_payment_system_actor.sql','be94a1f4154182b12fced5bfa37de0d6e4812618dcc2672cf5f1f9b35e8ba24f'],
  ['116_payment_reconciliation_system_actor.sql','bdb06607289ab1112cee0a31c80654b92ce24cb8a3c1a87dbe2a1b5f8029fc85']
];

const geofencePending = '101_geofence_transition_persistence.sql,102_geofence_transition_tenant_guards.sql,103_geofence_transition_policy.sql,104_geofence_transition_tenant_fk_indexes.sql';

test('Production migration workflow pins and applies the exact commerce/WMS 105-116 set', () => {
  assert.ok(workflow.includes("'" + pending105to116.join(',') + "'"));
  assert.ok(workflow.includes('Apply exact pending commerce/WMS migrations 105-116'));
  assert.ok(workflow.includes('Verify commerce/WMS 105-116 migration ledger and catalog postconditions'));
  assert.ok(workflow.includes('PRODUCTION_MIGRATION_105_116_VERIFIED'));
  for (const constraint of ['invoice_payments_system_actor_guard','payment_reconciliation_runs_system_actor_guard','invoice_payments_invoice_id_fkey','invoice_payments_actor_user_id_fkey','payment_reconciliation_runs_created_by_fkey','sc_customer_orders_invoice_tenant_fkey','sc_cycle_count_lines_lot_fk']) {
    assert.ok(workflow.includes(constraint), 'missing Production postcondition for ' + constraint);
  }
  assert.ok(workflow.includes('PRODUCTION_COMMERCE_TENANT_FOREIGN_KEY_DEFINITION_FAILED'));
  for (const [name, hash] of pins105to116) {
    assert.ok(workflow.includes('"' + name + ':' + hash + '"'), 'missing pinned SHA-256 for ' + name);
  }
});

test('Commerce/WMS migration path preserves Production approval, rollback, and HMAC key boundaries', () => {
  const header = workflow.slice(0, workflow.indexOf('permissions:'));
  assert.ok(header.includes('workflow_dispatch:'));
  assert.ok(header.includes('I_AUTHORIZE_PRIMARY_MIGRATION'));
  assert.ok(workflow.includes('environment: production-neon'));
  assert.ok(workflow.includes('Create rollback point (snapshot or disposable branch)'));

  const hmacStart = workflow.indexOf('      - name: Seed production HMAC key');
  const hmacEnd = workflow.indexOf('      - name: Publish HMAC env to Vercel production', hmacStart);
  assert.ok(hmacStart >= 0 && hmacEnd > hmacStart);
  const hmacStep = workflow.slice(hmacStart, hmacEnd);
  assert.ok(hmacStep.includes("if: needs.rehearse.outputs.pending == '" + geofencePending + "'"));
  assert.equal(hmacStep.includes('105_wms_cycle_counts.sql'), false);

  const publishStart = workflow.indexOf('      - name: Publish HMAC env to Vercel production');
  const publishEnd = workflow.indexOf('      - name: Upload migration evidence', publishStart);
  const publishStep = workflow.slice(publishStart, publishEnd);
  assert.ok(publishStep.includes("if: needs.rehearse.outputs.pending == '" + geofencePending + "'"));
});
