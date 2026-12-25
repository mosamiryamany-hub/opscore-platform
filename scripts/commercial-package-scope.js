'use strict';

// These paths remain fully tracked in Git. They are deliberately omitted only
// from the buyer-facing commercial ZIP to avoid shipping internal CI, closure
// ledgers, raw restore material, and seller operations records.
const EXCLUDED_PREFIXES = Object.freeze([
  '.github/',
  'backups/',
  'dist/',
  'evidence-pack/',
  'docs/archive/',
  'docs/architecture/',
  'docs/baseline/',
  'docs/closure/',
  'docs/enterprise/',
  'docs/ops/',
  'docs/verification/'
]);

const EXCLUDED_EXACT = new Set([
  'docs/00-START-HERE/DEMO_RUNBOOK.md',
  'docs/00-START-HERE/DEMO_SCRIPT.md',
  'docs/00-START-HERE/INTEGRATION_NOTES.md',
  'docs/05-deployed-release-verification.md',
  'docs/20-backup-restore.sh',
  'docs/AUTH0_WEB_OIDC_DEPLOYMENT.md',
  'docs/BACKUP_ENCRYPTION_KEY_CUSTODY.md',
  'docs/BACKUP_PRODUCTION_SUCCESS_20261204.json',
  'docs/COMMERCIAL_CERTIFICATION_REGISTER_2026-11-25.md',
  'docs/COMMERCIAL_CERTIFICATION_REGISTER_2026-11-26.md',
  'docs/DOCKER_RECREATE_ACCEPTANCE_REVALIDATION_2026-12-11.md',
  'docs/FINAL_DEPLOYMENT_BINDING_PLAN.md',
  'docs/HOSTED_VS_SELF_HOSTED_EVIDENCE.md',
  'docs/INSTALL_OPS_ADMIN_RECOVERY.md',
  'docs/KEYCLOAK_MULTI_PROVIDER_LOGIN.md',
  'docs/NEON_BACKUP_AND_RECOVERY_TRUTH.md',
  'docs/OFFHOST_S3_BACKUP_RUNBOOK.md',
  'docs/OPSCORE_BACKUP_B2_FINAL_REPORT.json',
  'docs/OPSCORE_BACKUP_B2_FINAL_REPORT.md',
  'docs/OPSCORE_NEON_PITR_RESTORE_REPORT.json',
  'docs/OPSCORE_NEON_PITR_RESTORE_REPORT.md',
  'docs/OPSCORE_SELF_HOSTED_ACCEPTANCE_REPORT.json',
  'docs/OPSCORE_SELF_HOSTED_ACCEPTANCE_REPORT.md',
  'docs/PRODUCTION_PRIMARY_RESTORE_PROOF.json',
  'docs/PRODUCTION_PRIMARY_RESTORE_PROOF_SPEC.md',
  'docs/RESTORED_ARTIFACTS_2026-12-14.md',
  'docs/RESTORE_FAULT_ACCEPTANCE_REVALIDATION_2026-12-11.md',
  'docs/SCHEDULED_ENCRYPTED_POSTGRES_BACKUP.md',
  'docs/SECTION4_BACKUP_DR_CLOSURE_AUDIT_2026-12-05.md',
  'docs/SECTION5_SELF_HOSTED_CLOSURE_2026-12-05.md',
  'docs/SECTION_11_OBSERVABILITY_RUNBOOK.md',
  'docs/SELF_HOSTED_PAIRED_OFFHOST_BACKUP.md',
  'docs/SELF_HOSTED_WAL_PITR.md',
  'docs/SUPPLY_CHAIN_SELECTIVE_HARVEST_AND_AUTODEPLOY.md',
  'docs/TEAM2_BACKUP_SELFHOSTED_LIVE_RECONCILIATION_2026-12-06.md',
  'docs/WEBHOOK_DLQ_OPERATIONS.md',
  'docs/backup-k2.json',
  'docs/backup.json',
  'docs/backup.stderr',
  'docs/basebackup.log',
  'docs/deployed-release-identity.json',
  'docs/item54-backup.json',
  'docs/item54-backup.stderr',
  'docs/item57-backup.json',
  'docs/item65-backup.json',
  'docs/item65-backup.stderr',
  'docs/legacy-vercel-gitlab-deploy.md',
  'docs/pg_restore.stderr',
  'docs/pr497-backup-postgres-encrypted.js',
  'docs/restored-fingerprint.txt'
]);

const EXCLUDED_FILE_PREFIXES = Object.freeze([
  'docs/OPSCORE_',
  'docs/PRODUCTION_',
  'docs/SECTION',
  'docs/TEAM',
  'docs/ITEMS_',
  'docs/RESTORE',
  'docs/RESTORED',
  'docs/NEON_',
  'docs/BACKUP_',
  'docs/commercial/BOUNDED_ACCEPTANCE_STATUS',
  'docs/commercial/BUYER_EVIDENCE_INDEX',
  'docs/commercial/BUYER_FINAL_VERIFICATION',
  'docs/commercial/COMMERCIAL_CLOSEOUT_FINAL',
  'docs/commercial/COMMERCIAL_CLOSURE_RESIDUALS',
  'docs/commercial/COMMERCIAL_HOLD_DECISION',
  'docs/commercial/COMMERCIAL_TRANSFER_CHECKLIST',
  'docs/commercial/GIS_MOBILE_ENGINEERING_CLOSURE',
  'docs/commercial/NEON_PLAN_LIMITS_NOTE',
  'docs/commercial/REMAINING_CLOSEOUT_CHECKLIST',
  'docs/commercial/SELLER_CODE_ONLY_CLOSEOUT',
  'docs/commercial/SELLER_COMMERCIAL_MODEL',
  'docs/release/FINAL_DEPLOYMENT_BINDING_PLAN',
  'docs/release/LIVE_RELEASE_STATEMENT',
  'docs/release/MANIFEST_ERRATA',
  'docs/release/OPSCORE_COMMERCIAL_STATUS',
  'docs/release/POST_V6_LIVE_EVIDENCE',
  'docs/release/SOURCE_TO_RELEASE_PROVENANCE_MATRIX',
  'docs/release/SUPPLY_CHAIN_SELECTIVE_HARVEST',
  'docs/release/UNIFIED_RELEASE',
  'docs/release/WEB_FINAL_PRODUCTION',
  'docs/release/WEB_MOBILE_FEATURE_PARITY',
  'docs/release/WEB_PRODUCTION_EVIDENCE',
  'docs/release/WS03_DATABASE_SECURITY_STATUS'
]);

const RELEASE_DOC_ALLOWLIST = new Set([
  'docs/release/CHANGELOG.md',
  'docs/release/COMMERCIAL_RELEASE_STATEMENT.json',
  'docs/release/INTEGRATION_CONTRACT.md',
  'docs/release/RELEASE_SCOPE.md'
]);

const GENERATED_BUYER_EVIDENCE_ALLOWLIST = new Set([
  'backend/docs/API_INVENTORY.json',
  'backend/docs/BUYER_INSTALLATION_VERIFICATION.json',
  // Required by backend/scripts/verify.js for the buyer package operational loop contract.
  'backend/docs/OPERATIONAL_LOOP.md',
  // Required by backend/scripts/verify.js to validate the current release documentation contract.
  'backend/docs/RELEASE_DOCUMENTATION_POLICY.json',
  // Required by backend/scripts/verify.js; this current-facing buyer document must ship in the archive.
  'backend/docs/COMMERCIAL_HANDOFF.md',
  // Required by backend/src/server.js at runtime; not seller-only evidence.
  'backend/docs/API_INVENTORY.json',
  'backend/docs/verification/RELEASE_TEST_RUN_RESULT.json',
  'backend/docs/verification/RELEASE_TEST_RUN_RESULT.sha256',
  'backend/docs/verification/SIGNED_TENANT_CONTEXT_ROUTE_MANIFEST.json'
]);

const CONTACT_CENTER_DOC_ALLOWLIST = new Set([
  'docs/contact-center/CRM_AND_SUPERVISOR_API_CONTRACT.md'
]);

// Mobile CI workflows required by buyer-package mobile contract tests and native source gates.
// Seller-only workflows remain excluded under .github/.
const MOBILE_WORKFLOW_ALLOWLIST = new Set([
  '.github/workflows/mobile-ios-archive-validation.yml',
  '.github/workflows/mobile-android-commercial-release.yml',
  '.github/workflows/mobile-android-preview-apk.yml',
  '.github/workflows/mobile-team3-acceptance.yml',
  '.github/workflows/mobile-ios-commercial-release.yml'
]);

function isInternalCommercialPath(relativePath) {
  const path = String(relativePath || '');
  if (!path) return false;
  if (MOBILE_WORKFLOW_ALLOWLIST.has(path)) return false;
  if (EXCLUDED_PREFIXES.some(prefix => path.startsWith(prefix))) return true;
  if (EXCLUDED_EXACT.has(path)) return true;
  if (EXCLUDED_FILE_PREFIXES.some(prefix => path.startsWith(prefix))) return true;
  if (path.startsWith('docs/release/') && !RELEASE_DOC_ALLOWLIST.has(path)) return true;
  if (path.startsWith('docs/contact-center/') && !CONTACT_CENTER_DOC_ALLOWLIST.has(path)) return true;
  if (path.startsWith('backend/docs/') && path !== 'backend/docs/openapi.json' && !GENERATED_BUYER_EVIDENCE_ALLOWLIST.has(path)) return true;
  if (path.startsWith('docs/self-hosted/') && path !== 'docs/self-hosted/RUNTIME_COMPOSE.md') return true;
  return false;
}

module.exports = { isInternalCommercialPath };
