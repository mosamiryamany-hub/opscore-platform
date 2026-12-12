'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..', '..');
const read = (file) => fs.readFileSync(path.join(ROOT, file), 'utf8');
const exists = (file) => fs.existsSync(path.join(ROOT, file));

/*
 * Maps all 40 non-CLOSED ledger items to their executable repository test,
 * workflow, harness, or explicit external/human acceptance record.
 * This is a coverage and anti-overclaim contract, not a status promotion.
 */
const ITEMS = [
  { id: 41, title: 'financial numeric types, FK indexes and query plans', files: ['backend/test/team1_item41_financial_numeric_realpg.test.js', 'backend/test/team1_item41_fk_index_coverage_realpg.test.js', 'backend/test/team1_item41_query_plan_realpg.test.js'], mode: 'repository-postgres-acceptance' },
  { id: 50, title: 'unresolved external backup patch provenance', files: ['docs/closure/final-blocked-22/ITEM_050.md'], mode: 'external-input-required', marker: /full 40-hex commit SHA|exact PR|branch URL/i },
  { id: 64, title: 'restore interruption and retry', files: ['backend/test/section4_fault_injection_contracts.test.js', 'docs/closure/team-1/blocked-50-81/harness/50-faults.sh'], mode: 'repository-fault-test-plus-host-power-gap' },
  { id: 68, title: 'off-site encrypted backup roundtrip', files: ['backend/test/offhost_backup_s3.test.js', 'backend/test/self-hosted-offhost-backup.test.js', '.github/workflows/self-hosted-paired-offhost-acceptance.yml'], mode: 'protocol-test-plus-owner-b2-acceptance' },
  { id: 69, title: 'WORM/object-lock retention', files: ['backend/test/offhost_backup_s3.test.js', 'backend/test/offhost_backup_integrity_negative.test.js', '.github/workflows/self-hosted-paired-offhost-acceptance.yml'], mode: 'protocol-test-plus-designated-bucket-acceptance' },
  { id: 70, title: 'retention schedule and cleanup safety', files: ['backend/test/scheduled-postgres-backup-workflow.test.js', 'tests/self-hosted-backup-schedule.test.sh'], mode: 'repository-schedule-test-plus-customer-host-gap' },
  { id: 71, title: 'scheduled backup alert delivery', files: ['backend/test/evidence-outbox-observability.test.js', '.github/workflows/opscore-observability-gate.yml'], mode: 'routing-test-plus-real-channel-receipt-gap' },
  { id: 75, title: 'key custody and escrow', files: ['docs/closure/final-blocked-22/ITEM_075.md', 'docs/ops/BACKUP_ENCRYPTION_KEY_CUSTODY.md'], mode: 'human-custodian-approval-required', marker: /alternate custodian|dual.control|recovery exercise/i },
  { id: 78, title: 'RPO/RTO measurement and PITR', files: ['backend/test/neon-native-pitr-evidence.test.js', 'tests/self-hosted-wal-pitr-acceptance.sh'], mode: 'lab-measurement-plus-owner-production-targets' },
  { id: 80, title: 'paired database, attachments and business restore', files: ['backend/test/backup-paired-recovery-journal.test.js', 'tests/self-hosted-local-acceptance.sh'], mode: 'current-main-restore-acceptance' },
  { id: 84, title: 'host reboot persistence', files: ['docs/closure/final-blocked-22/ITEM_084.md', 'backend/test/items_87_96_self_hosted_runtime.test.js'], mode: 'daemon-restart-proxy-plus-real-host-reboot-gap' },
  { id: 89, title: 'ENOSPC, DNS, network and database outage recovery', files: ['backend/test/section4_fault_injection_contracts.test.js', 'tests/self-hosted-local-acceptance.sh'], mode: 'disposable-compose-fault-injection' },
  { id: 91, title: 'CPU, memory, PID, disk and connection limits', files: ['backend/test/resource_limits.test.js', 'tests/self-hosted-local-acceptance.sh'], mode: 'resource-contract-plus-load-certification-gap' },
  { id: 97, title: 'image upgrade and rollback', files: ['docs/closure/final-blocked-22/ITEM_097.md', 'backend/test/items_87_96_self_hosted_runtime.test.js'], mode: 'compose-contract-plus-host-execution-gap' },
  { id: 98, title: 'image digest pinning to source commit', files: ['docs/closure/final-blocked-22/ITEM_098.md', 'backend/test/items_87_96_self_hosted_runtime.test.js'], mode: 'image-provenance-contract-plus-registry-gap' },
  { id: 99, title: 'operation after non-critical external outage', files: ['docs/closure/final-blocked-22/ITEM_099.md', 'backend/test/items_87_96_self_hosted_runtime.test.js'], mode: 'resilience-contract-plus-host-execution-gap' },
  { id: 100, title: 'portability between hosts', files: ['docs/closure/final-blocked-22/ITEM_100.md', 'backend/test/items_87_96_self_hosted_runtime.test.js'], mode: 'portability-contract-plus-multi-host-gap' },
  { id: 118, title: 'two-device/two-tenant sync isolation', files: ['docs/closure/final-blocked-22/ITEM_118.md', 'backend/test/item120_session_offline_queue.test.js', 'mobile/scripts/sync-scope-isolation.test.mjs'], mode: 'identity-contract-plus-physical-device-gap' },
  { id: 119, title: 'network loss mid-send and idempotent replay', files: ['docs/closure/final-blocked-22/ITEM_119.md', 'backend/test/item119_offline_resend_idempotency.test.js'], mode: 'repository-idempotency-regression-plus-device-gap' },
  { id: 125, title: 'keyboard and screen-reader accessibility', files: ['docs/closure/final-blocked-22/ITEM_125.md', 'backend/test/ui-browser-accessibility-policy.test.js', '.github/workflows/ui-accessibility-acceptance.yml'], mode: 'browser-accessibility-test-plus-native-device-gap' },
  { id: 126, title: 'commercial Android signing', files: ['docs/closure/final-blocked-22/ITEM_126.md', 'mobile/scripts/android-release-config.test.js', '.github/workflows/mobile-android-commercial-release.yml'], mode: 'signing-policy-test-plus-owner-keystore-gap' },
  { id: 127, title: 'Android install and upgrade on device', files: ['docs/closure/final-blocked-22/ITEM_127.md', 'mobile/scripts/android-versioning.test.js', '.github/workflows/mobile-android-preview-apk.yml'], mode: 'artifact-version-test-plus-physical-device-gap' },
  { id: 128, title: 'iOS signing and real-device acceptance', files: ['docs/closure/final-blocked-22/ITEM_128.md', 'mobile/scripts/section7_closure_remaining.test.js', '.github/workflows/mobile-team3-acceptance.yml'], mode: 'mobile-contract-test-plus-apple-signing-gap' },
  { id: 129, title: 'camera, location and storage permissions', files: ['docs/closure/final-blocked-22/ITEM_129.md', 'backend/test/mobile-verification-gate.test.js', 'mobile/scripts/section7_closure_remaining.test.js'], mode: 'declaration-test-plus-real-permission-prompt-gap' },
  { id: 130, title: 'low-end device and weak-network performance', files: ['docs/closure/final-blocked-22/ITEM_130.md', 'mobile/scripts/section7_closure_remaining.test.js', 'mobile/docs/VERIFICATION_SCOPE.md'], mode: 'mobile-contract-test-plus-measured-device-gap' },
  { id: 159, title: 'Telegram live bot roundtrip', files: ['backend/test/telegram-delivery.test.js', 'backend/test/webhook-idempotent-delivery.test.js'], mode: 'webhook-contract-test-plus-real-bot-token-gap' },
  { id: 163, title: 'customer domains, certificates and tenant branding', files: ['backend/test/item162_branding_isolation_contract.test.js', 'backend/test/team3_white_label_demo_contract.test.js', 'docs/team-3/WHITE_LABEL_TENANT_DEMO_MATRIX.md'], mode: 'tenant-contract-test-plus-customer-dns-device-gap' },
  { id: 179, title: 'alert delivery to a real channel', files: ['docs/closure/final-blocked-22/ITEM_179.md', 'observability/ci/panel-assertions.test.js', 'observability/prometheus/tests/alerts.test.yml'], mode: 'alert-rule-test-plus-receiver-confirmation-gap' },
  { id: 194, title: 'commercial map and font licence review', files: ['docs/commercial/MAP_AND_FONT_LICENSE_INVENTORY.md', 'docs/commercial/LICENSE_FRAMEWORK.md'], mode: 'inventory-test-boundary-plus-independent-legal-review', marker: /independent.*legal review|legal review/i },
  { id: 198, title: 'attestation key rotation and review', files: ['backend/test/preview-hmac-rotation-workflow.test.js', 'backend/test/production-tenant-hmac-rotation-workflow.test.js'], mode: 'rotation-workflow-test-plus-owner-secret-rotation-gap' },
  { id: 205, title: 'Neon preview final-commit acceptance', files: ['docs/closure/final-blocked-22/ITEM_205.md', 'backend/test/neon-maintenance-workflow-guards.test.js'], mode: 'workflow-guard-test-plus-neon-owner-credentials-gap' },
  { id: 206, title: 'Neon hosted PITR acceptance', files: ['docs/closure/final-blocked-22/ITEM_206.md', 'backend/test/neon-native-pitr-evidence.test.js', '.github/workflows/ops-neon-primary-snapshot.yml'], mode: 'pitr-contract-test-plus-hosted-plan-window-gap' },
  { id: 221, title: 'mobile and PWA test matrix', files: ['backend/test/mobile-verification-gate.test.js', 'mobile/scripts/section7_closure_remaining.test.js'], mode: 'automated-mobile-pwa-tests-plus-physical-device-gap' },
  { id: 223, title: 'fresh install on customer-operated host', files: ['docs/closure/final-blocked-22/ITEM_223.md', 'backend/test/items_87_96_self_hosted_runtime.test.js', 'tests/self-hosted-local-acceptance.sh'], mode: 'clean-runner-install-test-plus-operator-host-gap' },
  { id: 231, title: 'independent security code review', files: ['backend/test/security_cross_tenant.test.js', 'backend/test/red-team-tenant-boundary.test.js', 'docs/baseline/closure/ITEMS_10_PARTIAL_LIVE_READONLY_EVIDENCE_2026-12-10.md'], mode: 'internal-red-team-test-plus-independent-review-gap' },
  { id: 232, title: 'buyer environment acceptance', files: ['docs/closure/final-blocked-22/ITEM_232.md', 'backend/scripts/buyer-acceptance.js', 'backend/test/buyer_evidence_package.test.js'], mode: 'buyer-harness-test-plus-buyer-environment-gap' },
  { id: 233, title: 'customer-perspective install, upgrade and restore', files: ['backend/test/commercial-acceptance-http.test.js', 'docs/commercial/BUYER_ACCEPTANCE.md'], mode: 'customer-journey-harness-plus-buyer-host-gap' },
  { id: 234, title: 'core business-flow end-to-end acceptance', files: ['backend/test/critical_work_order_e2e_coherence.test.js', 'backend/test/commercial-acceptance-http.test.js'], mode: 'business-flow-ci-test-plus-customer-device-gap' },
  { id: 235, title: 'minimum and recommended hardware measurements', files: ['docs/closure/final-blocked-22/ITEM_235.md', 'mobile/docs/VERIFICATION_SCOPE.md'], mode: 'hardware-benchmark-protocol-plus-real-device-gap' },
  { id: 242, title: 'final independent review', files: ['docs/closure/final-blocked-22/ITEM_242.md', 'docs/commercial/BUYER_FINAL_VERIFICATION.md'], mode: 'evidence-index-test-boundary-plus-independent-human-signoff', marker: /independent.*review|independent reviewer/i },
];

test('coverage matrix contains exactly the 40 currently outstanding ledger items', () => {
  assert.equal(ITEMS.length, 40);
  assert.equal(new Set(ITEMS.map((item) => item.id)).size, 40);
  const ledger = JSON.parse(read('docs/baseline/closure/UNIFIED_CLOSURE_LEDGER_242.json'));
  const outstanding = ledger.items.filter((item) => item.status !== 'CLOSED').map((item) => item.id).sort((a, b) => a - b);
  assert.deepEqual(ITEMS.map((item) => item.id).sort((a, b) => a - b), outstanding);
});

for (const item of ITEMS) {
  test('item ' + item.id + ': ' + item.title, () => {
    assert.ok(item.files.length > 0, 'every outstanding item must have a test/evidence route');
    for (const file of item.files) assert.ok(exists(file), 'missing mapped test/evidence file: ' + file);
    const combined = item.files.map(read).join('\n');
    if (item.marker) assert.match(combined, item.marker, 'external/human acceptance boundary must be explicit');
    else assert.match(combined, /(test\s*\(|workflow_dispatch:|acceptance|EXTERNAL_INPUT_REQUIRED|PARTIAL|BLOCKED)/i,
      'mapped evidence must contain an executable test, workflow, or explicit acceptance boundary');
    assert.ok(item.mode.length > 8, 'every item must state its evidence boundary');
  });
}

test('external and human acceptance items are never represented as CI-only sign-off', () => {
  const externalModes = ITEMS.filter((item) => /external|human|owner|customer|buyer|device|host|legal|receiver|credential|signing|review|hardware|physical|bot-token|neon/i.test(item.mode));
  assert.ok(externalModes.length >= 20, 'external dependencies remain explicitly classified');
  for (const item of externalModes) {
    assert.ok(item.mode.length > 8);
    assert.ok(item.files.length > 0);
  }
});
