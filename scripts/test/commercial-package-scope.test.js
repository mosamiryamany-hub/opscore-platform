'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { isInternalCommercialPath } = require('../commercial-package-scope');

test('commercial ZIP excludes internal workflows, closure ledgers and raw restore artifacts', () => {
  for (const file of [
    '.github/workflows/opscore-secure-release.yml',
    '.github/workflows/opscore-ci.yml',
    '.github/workflows/production-migration.yml',
    '.github/workflows/collect-production-isolation-evidence.yml',
    'docs/closure/FINAL_EXECUTION_REPORT.md',
    'docs/baseline/closure/OPSCORE_BASELINE_AUDIT.md',
    'docs/ops/NEON_BACKUP_AND_RECOVERY_TRUTH.md',
    'docs/verification/TENANT_ISOLATION_MATRIX.json',
    'docs/backup.json',
    'docs/basebackup.log',
    'docs/commercial/COMMERCIAL_HOLD_DECISION_2026-11-12.md',
    'docs/release/UNIFIED_RELEASE_MANIFEST.json',
    'backend/docs/verification/PRODUCTION_RECOVERY_POINT.json'
  ]) assert.equal(isInternalCommercialPath(file), true, file);
});

test('commercial ZIP retains buyer handoff, install, API contract, source and release-boundary docs', () => {
  for (const file of [
    'mobile/BUILD.md',
    'docs/BUYER_INSTALLATION_GUIDE.md',
    'docs/DEPLOYMENT_HANDOFF_CHECKLIST.md',
    'docs/SELF_HOSTED_BUYER_EDITION_2026-11-24.md',
    'docs/contact-center/CRM_AND_SUPERVISOR_API_CONTRACT.md',
    'docs/self-hosted/RUNTIME_COMPOSE.md',
    'docs/release/COMMERCIAL_RELEASE_STATEMENT.json',
    'docs/release/RELEASE_SCOPE.md',
    'backend/docs/openapi.json',
    'backend/docs/OPERATIONAL_LOOP.md',
    'backend/docs/RELEASE_DOCUMENTATION_POLICY.json',
    'backend/docs/COMMERCIAL_HANDOFF.md',
    'backend/docs/API_INVENTORY.json',
    'backend/docs/BUYER_INSTALLATION_VERIFICATION.json',
    'backend/docs/verification/RELEASE_TEST_RUN_RESULT.json',
    'backend/docs/verification/SIGNED_TENANT_CONTEXT_ROUTE_MANIFEST.json'
  ]) assert.equal(isInternalCommercialPath(file), false, file);
});

test('only the five required mobile workflows are allowlisted in the buyer package', () => {
  for (const file of [
    '.github/workflows/mobile-ios-archive-validation.yml',
    '.github/workflows/mobile-android-commercial-release.yml',
    '.github/workflows/mobile-android-preview-apk.yml',
    '.github/workflows/mobile-team3-acceptance.yml',
    '.github/workflows/mobile-ios-commercial-release.yml'
  ]) assert.equal(isInternalCommercialPath(file), false, file);
  for (const file of [
    '.github/workflows/opscore-secure-release.yml',
    '.github/workflows/opscore-ci.yml',
    '.github/workflows/production-migration.yml',
    '.github/workflows/collect-production-isolation-evidence.yml'
  ]) assert.equal(isInternalCommercialPath(file), true, file);
});
