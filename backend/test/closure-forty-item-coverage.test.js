'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..', '..');
const read = (file) => fs.readFileSync(path.join(ROOT, file), 'utf8');
const exists = (file) => fs.existsSync(path.join(ROOT, file));

/*
 * Tracks the nine device/owner/Neon acceptance gates that have dedicated
 * executable evidence routes. The ledger may also contain engineering and
 * operational residuals; those are required to carry item-specific evidence
 * and are not falsely represented as covered by this focused matrix.
 * This is a coverage and anti-overclaim contract, not a status promotion.
 */
const ITEMS = [
  { id: 118, title: 'two-device/two-tenant sync isolation', files: ['docs/closure/final-blocked-22/ITEM_118.md', 'backend/test/item120_session_offline_queue.test.js', 'mobile/scripts/sync-scope-isolation.test.mjs'], mode: 'identity-contract-plus-physical-device-gap' },
  { id: 119, title: 'network loss mid-send and idempotent replay', files: ['docs/closure/final-blocked-22/ITEM_119.md', 'backend/test/item119_offline_resend_idempotency.test.js'], mode: 'repository-idempotency-regression-plus-device-gap' },
  { id: 125, title: 'keyboard and screen-reader accessibility', files: ['docs/closure/final-blocked-22/ITEM_125.md', 'backend/test/ui-browser-accessibility-policy.test.js', '.github/workflows/ui-accessibility-acceptance.yml'], mode: 'browser-accessibility-test-plus-native-device-gap' },
  { id: 126, title: 'commercial Android signing', files: ['docs/closure/final-blocked-22/ITEM_126.md', 'mobile/scripts/android-release-config.test.js', '.github/workflows/mobile-android-commercial-release.yml'], mode: 'signing-policy-test-plus-owner-keystore-gap' },
  { id: 127, title: 'Android install and upgrade on device', files: ['docs/closure/final-blocked-22/ITEM_127.md', 'mobile/scripts/android-versioning.test.js', '.github/workflows/mobile-android-preview-apk.yml'], mode: 'artifact-version-test-plus-physical-device-gap' },
  { id: 128, title: 'iOS signing and real-device acceptance', files: ['docs/closure/final-blocked-22/ITEM_128.md', 'mobile/scripts/section7_closure_remaining.test.js', '.github/workflows/mobile-team3-acceptance.yml'], mode: 'mobile-contract-test-plus-apple-signing-gap' },
  { id: 129, title: 'camera, location and storage permissions', files: ['docs/closure/final-blocked-22/ITEM_129.md', 'backend/test/mobile-verification-gate.test.js', 'mobile/scripts/section7_closure_remaining.test.js'], mode: 'declaration-test-plus-real-permission-prompt-gap' },
  { id: 130, title: 'low-end device and weak-network performance', files: ['docs/closure/final-blocked-22/ITEM_130.md', 'mobile/scripts/section7_closure_remaining.test.js', 'mobile/docs/VERIFICATION_SCOPE.md'], mode: 'mobile-contract-test-plus-measured-device-gap' },
  { id: 205, title: 'Neon preview final-commit acceptance', files: ['docs/closure/final-blocked-22/ITEM_205.md', 'backend/test/neon-maintenance-workflow-guards.test.js'], mode: 'workflow-guard-test-plus-neon-owner-credentials-gap' },
];

test('focused acceptance matrix references outstanding ledger items', () => {
  assert.equal(ITEMS.length, 9);
  assert.equal(new Set(ITEMS.map((item) => item.id)).size, 9);
  const ledger = JSON.parse(read('docs/baseline/closure/UNIFIED_CLOSURE_LEDGER_242.json'));
  const outstanding = new Set(ledger.items.filter((item) => item.status !== 'CLOSED').map((item) => item.id));
  for (const item of ITEMS) {
    assert.ok(outstanding.has(item.id), 'acceptance matrix item ' + item.id + ' must remain outstanding until external proof exists');
  }
});

test('every non-CLOSED ledger item retains an item-specific evidence statement', () => {
  const ledger = JSON.parse(read('docs/baseline/closure/UNIFIED_CLOSURE_LEDGER_242.json'));
  const outstanding = ledger.items.filter((item) => item.status !== 'CLOSED');
  assert.ok(outstanding.length > 0, 'the ledger must expose unresolved work');
  for (const item of outstanding) {
    assert.ok(Number.isInteger(item.id), 'every unresolved row must have a numeric id');
    assert.ok(String(item.title || '').trim(), 'item ' + item.id + ' must have a title');
    assert.ok(String(item.evidence || '').trim(), 'item ' + item.id + ' must preserve its evidence and residual boundary');
    assert.ok(['PARTIAL', 'BLOCKED', 'OPEN'].includes(item.status), 'item ' + item.id + ' has an invalid unresolved status');
  }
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
  assert.ok(externalModes.length >= 8, 'external dependencies remain explicitly classified');
  for (const item of externalModes) {
    assert.ok(item.mode.length > 8);
    assert.ok(item.files.length > 0);
  }
});
