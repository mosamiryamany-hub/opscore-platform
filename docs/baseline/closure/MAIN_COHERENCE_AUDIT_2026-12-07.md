# Main coherence audit — 2026-12-07

## Scope and immutable baseline

- Repository: mosamiryamany-hub/opscore-platform
- Audited source baseline: 2eac71540089692eebf546f1e85a8c3b7999d6c7
- Recursive Git tree: 1,269 tracked blobs; 84 PostgreSQL migration files; 254 direct exact method/path route checks in backend/src/server.js.
- This is a source-tree audit. It does not claim live Production, Neon, buyer-device, or customer-runtime acceptance.

## Confirmed defects found and corrected in this branch

### 1. Duplicate audit verification route — runtime defect

The server registered GET /api/v1/audit/verify twice. The first handler called store.auditChainVerification(c), but the Store has no such method. It shadowed the later valid handler store.verifyAuditChain(c). Since the request dispatcher returns on the first match, the valid implementation was unreachable and the endpoint could fail at runtime.

Correction: removed the invalid first registration; retained the implemented verifyAuditChain handler. Added regression assertions for uniqueness and method existence.

### 2. Duplicate search route — dead conflicting handler

The server registered GET /api/v1/search twice. The first handler calls the implemented store.unifiedSearch; the later handler calls store.universalSearch, which is not implemented on Store and was unreachable because the first handler returned.

Correction: removed the dead later registration; retained the working unifiedSearch handler. Added regression assertions.

### 3. Production migration parity could report a false PASS

The previous parity script compared only migration filenames. It did not compare the schema_migrations.sha256 value to the source migration bytes. A changed migration with the same filename could therefore be reported as applied. The script also used rejectUnauthorized: false, disabling PostgreSQL TLS certificate verification, and did not wrap the measurement in an explicit read-only transaction.

Correction: parity now computes SHA-256 for every supported source migration, reads both filename and checksum from the ledger, and reuses the canonical migration planner. Checksum drift, missing rows, duplicate rows, malformed rows and orphaned ledger rows block the verdict. TLS certificate verification is enabled, the DB measurement is enclosed in BEGIN READ ONLY / ROLLBACK, and the client is closed in a finally block. Added unit tests for exact match, checksum drift, missing/duplicate/orphaned rows, and suffix migrations.

Important limitation: this intentionally stricter gate may now fail on databases carrying historical checksum drift until their exact catalog-equivalence/forward-repair evidence is supplied. A previous filename-only PASS must not be carried forward as exact parity.

### 4. Workflow trigger and source identity mismatch

The parity workflow previously ran on push only when its YAML file changed, not when the parity script, migration planner, or SQL migrations changed. It also checked out main unconditionally while stamping github.sha into the evidence; a manual dispatch from a non-main ref could therefore label main's checked-out code with a different SHA.

Correction: added all parity source and migration paths to the push filter, restricted the job to refs/heads/main, and checked out github.sha so the evidence identity and measured source are the same commit.

## Duplicate inventory — classification, not blind deletion

The Git tree contains three exact-blob duplicate groups (six paths total):

- .nvmrc and backend/.nvmrc: identical runtime pin; intentional root/backend mirror unless a single-source runtime contract is adopted.
- backend/RELEASE_COMPONENT_SHA256SUMS.txt and backend/RELEASE_FILE_SHA256SUMS.txt: byte-identical checksum manifests under two names; likely compatibility aliases, not deleted without consumer inventory.
- backend/docs/verification/POSTGRES_HTTP_ACCEPTANCE_RESULT.json.sha256 and backend/docs/verification/POSTGRES_HTTP_ACCEPTANCE_RESULT.sha256: byte-identical sidecar checksum records; redundant naming, but retained pending consumer/reference check.

Repeated basenames such as package.json, db.js, README.md, and Dockerfile are not classified as duplicates because they belong to separate runtimes, packages, or contexts. No files were deleted on the basis of basename alone.

The two Neon primary-snapshot workflows have different operational contracts (inventory/create vs guarded rotation and optional deletion); they are similar but not proven redundant. They were retained.

## Remaining documentation inconsistency

The authoritative 242-item ledger still points to 35bcfd923d5edf5994d23a1232dbf51bdb9b1fba, not the audited baseline above. Its own revalidation.status remains PENDING_ITEM_BY_ITEM_REVALIDATION, with zero revalidated and zero promoted items. This audit does not alter the 242 statuses or promote any item. The ledger pointer correction must be a separate, explicit metadata-only change, retaining the zero-revalidation warning.

Several closure and commercial reports are intentionally dated historical snapshots (November 2026 or earlier December snapshots). They must not be presented as current-head acceptance evidence. Their dates and old SHAs remain part of the audit trail.

## Verification boundary

- Added deterministic unit coverage; CI must execute it on this branch.
- No live Production database was accessed by this source change.
- No Neon Preview migration/HTTP acceptance, Production PITR, deployment, or buyer-runtime acceptance is claimed.
- No main ref was modified. No PR was merged. No branches were deleted.

## Additional document drift found and corrected

- backend/docs/PRODUCT_SCOPE.md duplicated backend/PRODUCT_SCOPE.md with only a stale version heading (0.11.56 vs 0.11.62). The duplicate's heading is now aligned to the current backend package version.
- backend/SALES_README.md stated Expo mobile source 0.1.16 and Expo SDK 58.0.23, while mobile/package.json and mobile/app.json both specify 0.1.17 and the mobile dependency manifest specifies Expo ^58.0.26. Corrected those stale version claims and marked the backend file as supplementary to the root canonical sales overview.
- The root and backend sales readmes are not byte-identical and carry different levels of detail; they are retained as separate audience documents rather than blindly overwritten.

## Ledger pointer and reconciliation consistency correction

- Rebound JSON `UNIFIED_CLOSURE_LEDGER_242.json.main` and its Markdown projection to the exact audited baseline `2eac71540089692eebf546f1e85a8c3b7999d6c7`.
- Preserved the former `35bcfd923d5edf5994d23a1232dbf51bdb9b1fba` pointer in JSON pointer history and retained the earlier pointer-divergence note.
- Kept all 242 item statuses, evidence rows and counts unchanged: CLOSED 77 / PARTIAL 26 / OPEN 64 / BLOCKED 75. Revalidation remains pending with zero items revalidated and zero promoted.
- Marked `OPSCORE_242_RECONCILIATION.json/.md` explicitly as a historical evidence-class snapshot generated against main `59b8533014d062c5398ec8fcce97cfe0abc09580`; it is not a current-main reconciliation. The underlying historical item classifications were not rewritten or represented as fresh.
