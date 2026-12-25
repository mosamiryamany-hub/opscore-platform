'use strict';

// These paths remain fully tracked in Git. They are deliberately omitted only
// from the buyer-facing commercial ZIP to avoid shipping internal CI, closure
// ledgers, raw restore material, and seller operations records.
const EXCLUDED_PREFIXES = Object.freeze([
  '.github/',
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

const EXCLUDED_PATTERNS = Object.freeze([
  /^docs\\/(?:OPSCORE_|PRODUCTION_|SECTION|TEAM|ITEMS_|RESTORE|RESTORED|NEON_|BACKUP_)/i,
  /^docs\\/commercial\\/(?:BOUNDED_ACCEPTANCE_STATUS|BUYER_EVIDENCE_INDEX|BUYER_FINAL_VERIFICATION|COMMERCIAL_CLOSEOUT_FINAL|COMMERCIAL_CLOSURE_RESIDUALS|COMMERCIAL_HOLD_DECISION|COMMERCIAL_TRANSFER_CHECKLIST|GIS_MOBILE_ENGINEERING_CLOSURE|NEON_PLAN_LIMITS_NOTE|REMAINING_CLOSEOUT_CHECKLIST|SELLER_CODE_ONLY_CLOSEOUT|SELLER_COMMERCIAL_MODEL)\\./i,
  /^docs\\/release\\/(?:FINAL_DEPLOYMENT_BINDING_PLAN|LIVE_RELEASE_STATEMENT|MANIFEST_ERRATA|OPSCORE_COMMERCIAL_STATUS|POST_V6_LIVE_EVIDENCE|SOURCE_TO_RELEASE_PROVENANCE_MATRIX|SUPPLY_CHAIN_SELECTIVE_HARVEST|UNIFIED_RELEASE|WEB_FINAL_PRODUCTION|WEB_MOBILE_FEATURE_PARITY|WEB_PRODUCTION_EVIDENCE|WS03_DATABASE_SECURITY_STATUS)\\./i
]);

const RELEASE_DOC_ALLOWLIST = new Set([
  'docs/release/CHANGELOG.md',
  'docs/release/COMMERCIAL_RELEASE_STATEMENT.json',
  'docs/release/INTEGRATION_CONTRACT.md',
  'docs/release/RELEASE_SCOPE.md'
]);

const CONTACT_CENTER_DOC_ALLOWLIST = new Set([
  'docs/contact-center/CRM_AND_SUPERVISOR_API_CONTRACT.md'
]);

function isInternalCommercialPath(relativePath) {
  const path = String(relativePath || '').replace(/\\\\/g, '/').replace(/^\\.\\//, '');
  if (!path) return false;
  if (EXCLUDED_PREFIXES.some(prefix => path.startsWith(prefix))) return true;
  if (EXCLUDED_EXACT.has(path)) return true;
  if (EXCLUDED_PATTERNS.some(pattern => pattern.test(path))) return true;
  if (path.startsWith('docs/release/') && !RELEASE_DOC_ALLOWLIST.has(path)) return true;
  if (path.startsWith('docs/contact-center/') && !CONTACT_CENTER_DOC_ALLOWLIST.has(path)) return true;
  if (path.startsWith('backend/docs/') && path !== 'backend/docs/openapi.json') return true;
  if (path.startsWith('docs/self-hosted/') && path !== 'docs/self-hosted/RUNTIME_COMPOSE.md') return true;
  return false;
}

module.exports = { isInternalCommercialPath };
