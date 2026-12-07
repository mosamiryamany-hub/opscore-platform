# Top 10 branch file-level review (vs main `db9733f`)

| Branch | ahead | behind | added missing on main | Decision |
|--------|------:|-------:|----------------------:|----------|
| `feat/section4-backup-dr-closure-20261205` | 264 | 142 | 0 | ALREADY_IN_MAIN |
| `security/section-2-closure-2026-12-05` | 118 | 161 | 11 | DUPLICATE_OR_SUPERSEDED |
| `feat/self-hosted-backup-schedule-alerting-20261201` | 255 | 235 | 1 | IMPORT_BEST_CANDIDATE |
| `feat/self-hosted-paired-offhost-backup-20261130` | 173 | 235 | 1 | IMPORT_BEST_CANDIDATE |
| `closure/sections-2-3-reconcile-2026-12-05` | 77 | 102 | 15 | DUPLICATE_OR_SUPERSEDED |
| `feat/gis-signed-rls-query-contract-20261127` | 87 | 276 | 0 | ALREADY_IN_MAIN |
| `integration/gis-crm-migration-sequence-20261128` | 192 | 276 | 0 | ALREADY_IN_MAIN |
| `fix/security-mobile-and-release-attestation-20261201` | 39 | 235 | 3 | IMPORT_BEST_CANDIDATE |
| `fix/security-tenant-pool-definer-isolation-20261201` | 116 | 235 | 4 | IMPORT_BEST_CANDIDATE |
| `fix/self-hosted-encrypted-atomic-recovery-20261130` | 71 | 235 | 1 | IMPORT_BEST_CANDIDATE |

## Unique path samples (import candidates only)
### `feat/section4-backup-dr-closure-20261205` — ALREADY_IN_MAIN
No unique added paths remain versus main; divergence is historical commits only

### `security/section-2-closure-2026-12-05` — DUPLICATE_OR_SUPERSEDED
Migration numbers collide with main 082/084; do not import renumbered duplicates
- `backend/scripts/secret-canary-acceptance.js`
- `backend/sql/postgres/081_revoke_public_execute_on_app_functions.sql`
- `backend/src/known-secret-redactor.js`
- `backend/test/admin-route-rbac-matrix.test.js`
- `backend/test/pg-database-no-naked-pool.test.js`
- `backend/test/section2-postgres-live-security.test.js`
- `backend/test/vercel-deploy-oidc-scope.test.js`
- `docs/baseline/closure/SECTION_2_3_COMBINED_REVALIDATION_2026-12-05.md`

### `feat/self-hosted-backup-schedule-alerting-20261201` — IMPORT_BEST_CANDIDATE
Unique paths exist; selective recovery required after security review
- `.github/workflows/resolve-mobile-dependency-lock.yml`

### `feat/self-hosted-paired-offhost-backup-20261130` — IMPORT_BEST_CANDIDATE
Unique paths exist; selective recovery required after security review
- `.github/workflows/resolve-mobile-dependency-lock.yml`

### `closure/sections-2-3-reconcile-2026-12-05` — DUPLICATE_OR_SUPERSEDED
Migration numbers collide with main 082/084; do not import renumbered duplicates
- `backend/scripts/postgres-upgrade-path-acceptance.js`
- `backend/scripts/secret-canary-acceptance.js`
- `backend/sql/postgres/083_transaction_only_signed_rls_context.sql`
- `backend/src/csrf-protection.js`
- `backend/src/known-secret-redactor.js`
- `backend/test/admin-route-rbac-matrix.test.js`
- `backend/test/csrf-protection.test.js`
- `backend/test/pg-database-no-naked-pool.test.js`

### `feat/gis-signed-rls-query-contract-20261127` — ALREADY_IN_MAIN
No unique added paths remain versus main; divergence is historical commits only

### `integration/gis-crm-migration-sequence-20261128` — ALREADY_IN_MAIN
No unique added paths remain versus main; divergence is historical commits only

### `fix/security-mobile-and-release-attestation-20261201` — IMPORT_BEST_CANDIDATE
Unique paths exist; selective recovery required after security review
- `.github/workflows/opscore-release-inventory-preview.yml`
- `backend/test/mobile-audit-provenance.test.js`
- `backend/test/release-inventory-preview-workflow.test.js`

### `fix/security-tenant-pool-definer-isolation-20261201` — IMPORT_BEST_CANDIDATE
Unique paths exist; selective recovery required after security review
- `.github/workflows/self-hosted-container-security.yml`
- `backend/scripts/check-docker-runtime-versions.js`
- `backend/test/docker-runtime-version-gate.test.js`
- `backend/test/tenant-release-contract.test.js`

### `fix/self-hosted-encrypted-atomic-recovery-20261130` — IMPORT_BEST_CANDIDATE
Unique paths exist; selective recovery required after security review
- `.github/workflows/resolve-mobile-dependency-lock.yml`
