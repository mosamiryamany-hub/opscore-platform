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

const pending117to125 = [
  '117_consent_bound_technician_tracking_sessions.sql',
  '118_delivery_operations.sql',
  '119_fleet_telemetry.sql',
  '120_geofence_event_retention.sql',
  '121_privacy_purge_receipt_runtime_grant.sql',
  '122_delivery_fleet_fk_covering_indexes.sql',
  '123_owner_approval_login_gate.sql',
  '124_owner_approval_definer_boundary.sql',
  '125_restore_inventory_immutable_runtime_acl.sql'
];
const pins117to125 = [
  ['117_consent_bound_technician_tracking_sessions.sql','18a4441f6e6d5ab934c1d52f4b9dd8cbbf9fb0495ddb695bfd7fcf5e638fe398'],
  ['118_delivery_operations.sql','cd7239074a99b0946daf975fe4c5bd4432c17c60ab9b18b895d6d0cebc954477'],
  ['119_fleet_telemetry.sql','195d941ef6b77a4909795b25e6bb5401e45cebdf6aab1bbdcd7fe20547ab57bc'],
  ['120_geofence_event_retention.sql','a0abc80b2b239e1c9db8a667422602e257a1cf95c1ffe1ed9be42f7fbe8c947d'],
  ['121_privacy_purge_receipt_runtime_grant.sql','4d4a7c02dda3cfff4a587d888536f9726f05385f7f0b003dbff18940e9a4fd4f'],
  ['122_delivery_fleet_fk_covering_indexes.sql','441dbec2baea0aa440944225387f5e609c6126e9bf15b10fce250b1a1c8c7058'],
  ['123_owner_approval_login_gate.sql','f06898975ca7c0553b66774b0517b45506bf8f9d3bf5d380f38475e9db37d5b2'],
  ['124_owner_approval_definer_boundary.sql','0308b4b956f777bc4c8c8e56c7eb4a5bbfe68f06fb776d5f321f251b1473a804'],
  ['125_restore_inventory_immutable_runtime_acl.sql','8242d709ae106a2713524fb5ae02cab728aa1f9d44618701c041bf322420c86f']
];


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


test('Production migration workflow pins, applies, and verifies the exact 117-125 set', () => {
  assert.ok(workflow.includes("'" + pending117to125.join(',') + "'"));
  assert.ok(workflow.includes('Apply exact pending World Room, owner approval and inventory ACL migrations 117-125'));
  assert.ok(workflow.includes('Verify World Room, owner approval and inventory ACL migrations 117-125'));
  assert.ok(workflow.includes('PRODUCTION_MIGRATION_117_125_VERIFIED'));
  assert.ok(workflow.includes('PRODUCTION_MIGRATION_088_125_MANIFEST_COUNT'));
  assert.ok(workflow.includes('PRODUCTION_MIGRATION_088_125_LEDGER_COUNT'));
  assert.ok(workflow.includes('PRODUCTION_MIGRATION_088_125_LEDGER_MISMATCH'));
  assert.ok(workflow.includes('migrations088to125:allRows'));
  assert.ok(workflow.includes('ROLLBACK_POINT_ID'));
  assert.ok(workflow.includes('rollbackPointId:process.env.ROLLBACK_POINT_ID'));

  for (const [name, hash] of pins117to125) {
    assert.ok(workflow.includes('"' + name + ':' + hash + '"'), 'missing pinned SHA-256 for ' + name);
  }
  for (const table of ['sc_stock_movements','sc_stock_transfers','sc_customer_order_events','sc_item_lots','sc_stock_reservations','sc_inventory_ledger']) {
    assert.ok(workflow.includes(table), 'missing Production RLS/ACL postcondition for ' + table);
  }
  assert.ok(workflow.includes('PRODUCTION_APPEND_ONLY_RUNTIME_ACL_FAILED'));
  assert.ok(workflow.includes('PRODUCTION_RESERVATION_RUNTIME_ACL_FAILED'));
  assert.ok(workflow.includes('backend/docs/verification/PRODUCTION_MIGRATION_117_125_EVIDENCE.json'));
});

const pending126to128 = [
  '126_email_login_otp.sql',
  '127_repair_email_login_otp_auth_plane.sql',
  '128_auth_login_throttle_repair.sql'
];
const pins126to128 = [
  ['126_email_login_otp.sql','7d58c466f4ef2e7818570f09cfd9f6e1ed92474189a8f7e88559ddc835c11345'],
  ['127_repair_email_login_otp_auth_plane.sql','d1064b6202974c44bdeefd1795d8af7f4bc3dcb364fcb8003a4e2d38aa8d510d'],
  ['128_auth_login_throttle_repair.sql','dd2999eb4e52ed0a9fc325b854dd25c5862df28be536722a007b2b95f5186ca7']
];

test('Production migration workflow pins, applies, and verifies auth throttle migrations 126-128', () => {
  assert.ok(workflow.includes("'" + pending126to128.join(',') + "'"));
  assert.ok(workflow.includes("'128_auth_login_throttle_repair.sql'"));
  const pending127to128 = '127_repair_email_login_otp_auth_plane.sql,128_auth_login_throttle_repair.sql';
  assert.ok(workflow.includes("'" + pending127to128 + "'"));
  assert.ok(workflow.includes("if [ \"$pending\" = '" + pending127to128 + "' ]; then"));
  assert.ok((workflow.match(/needs\.rehearse\.outputs\.pending == '127_repair_email_login_otp_auth_plane\.sql,128_auth_login_throttle_repair\.sql'/g) || []).length >= 2);
  assert.ok(workflow.includes('Apply exact pending password-auth schema repair migrations 126-128'));
  assert.ok(workflow.includes('Verify password-auth schema migrations 126-128 and login throttle RLS'));
  assert.ok(workflow.includes('PRODUCTION_AUTH_MIGRATION_126_128_VERIFIED'));
  assert.ok(workflow.includes('PRODUCTION_LOGIN_THROTTLE_RLS_ACL_FAILED'));
  assert.ok(workflow.includes('PRODUCTION_DORMANT_OTP_TABLE_RLS_ACL_FAILED'));
  assert.ok(workflow.includes("dormantOtpSchemaApplied:need.some(([name])=>name==='127_repair_email_login_otp_auth_plane.sql')"));
  assert.ok(workflow.includes("need.some(([name])=>name==='127_repair_email_login_otp_auth_plane.sql')"));
  assert.ok(workflow.includes('rollbackPointId:process.env.ROLLBACK_POINT_ID'));
  for (const [name, hash] of pins126to128) {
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


test('Production migration workflow handles the live state where 117-124 are already applied and only 125 is pending', () => {
  const pending125 = '125_restore_inventory_immutable_runtime_acl.sql';
  assert.ok(workflow.includes("'" + pending125 + "'"));
  assert.ok(workflow.includes('Apply exact pending inventory ACL migration 125'));
  assert.ok(workflow.includes('Verify prior migrations 117-124 and inventory ACL migration 125'));
  assert.ok(workflow.includes('PRODUCTION_MIGRATION_125_VERIFIED'));
  assert.ok(workflow.includes('ROLLBACK_POINT_ID: ${{ needs.rehearse.outputs.snapshot_id }}'));
  assert.ok(workflow.includes('PRODUCTION_MIGRATION_117_125_LEDGER_COUNT'));
  assert.ok(workflow.includes('PRODUCTION_APPEND_ONLY_RUNTIME_ACL_FAILED'));
  assert.ok(workflow.includes('PRODUCTION_RESERVATION_RUNTIME_ACL_FAILED'));
  assert.ok(workflow.includes('PRODUCTION_INVENTORY_LEDGER_IMMUTABILITY_TRIGGER_MISSING'));
});

test('Supply-chain migration sources preserve exact Production ledger digests', () => {
  const crypto = require('node:crypto');
  const expected = [
    ['090_supply_chain_customer_marketplace.sql','43f1a8d813f6519864dbceb09134b2ef0ec633ef9a0266a4ad45bd08c88f0344'],
    ['091_supply_chain_ledger_reservations_serials.sql','4846646b293314822b4ea5c2624d489244b8fd13ecce3509f8a5cc0d9d5b5395']
  ];
  for (const [name, digest] of expected) {
    const file = path.resolve(__dirname, '../sql/postgres', name);
    const actual = crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
    assert.equal(actual, digest, 'historical Production digest mismatch for ' + name);
  }
});
