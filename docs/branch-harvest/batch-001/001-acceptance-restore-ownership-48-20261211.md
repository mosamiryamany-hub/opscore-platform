# Branch Harvest Report 001 — acceptance/restore-ownership-48-20261211

- Inspection date: 2026-12-14
- Branch: `acceptance/restore-ownership-48-20261211`
- Branch head (PR #895 head SHA; compare target): `4084909bca5dd4329b463e4cf254c61c592b0a0a`
- Main comparison SHA: `7124c7992e77a95e8ee3d20df51f1be61e7bd766`
- Merge base: `7c53ceec0a82a2e293f9ec7c2a9098c619276058`
- Compare: 7 commits ahead / 143 behind; 2 changed files; status `diverged`.
- PR: [#895](https://github.com/mosamiryamany-hub/opscore-platform/pull/895), closed, **not merged**.
- Confidence: high for code/CI facts; medium for deletion dependency review until the wider Actions/deployment inventory is checked.

## 1. Changed files

| Path | Change | Review |
|---|---:|---|
| `.github/workflows/backup-restore-ownership-acceptance.yml` | added, 51 lines | Manual, PR-path and push-to-main triggers; read-only contents permission; pinned checkout/upload actions; 30-minute timeout; uploads JSON artifact for 30 days. |
| `tests/backup-restore-ownership-acceptance.sh` | added, 230 lines | Disposable PostgreSQL 18 source/target containers; roles-only dump; custom-format database dump; restore with `--create --exit-on-error`; catalog and behavior checks. |

No SQL migration, application service/API, web UI, Android/iOS, production configuration or dependency manifest is changed in this branch.

## 2. Feature-level comparison

### A. Cross-cluster role and database restore acceptance
**Classification: `UNIQUE_PARTIAL`**

The branch adds a two-container source-to-empty-target workflow, exports selected roles using `pg_dumpall --roles-only`, restores roles and a database archive, and compares selected catalog state. This is a distinct acceptance shape from the current main test, which creates a disposable schema, dumps/restores that schema in the same disposable database, and checks schema/object ownership and ACLs.

Gaps in the branch assertion coverage:
- It creates the database with `app_owner` but does not assert database ownership after restore.
- It does not compare function owners or function ACLs.
- The catalog snapshot compares selected table/schema/sequence ownership, table ACLs, selected column ACLs, RLS flags and policies; it is not a complete database-wide catalog parity proof.
- The role-export grep is limited to matching `CREATE ROLE` / `ALTER ROLE` lines for three named roles; it does not independently verify all role attributes or role memberships after restore.
- No production/customer restore is performed; both containers are disposable CI fixtures.

This branch-only cross-cluster/role-restoration acceptance should be retained as a potential supplementary test until its gaps and ongoing operational value are resolved.

### B. Main's item-48 ownership/ACL implementation and proof
**Classification: `MAIN_STRONGER` for the repository's item-48 implementation and object-level proof.**

At the comparison SHA, main contains:
- `backend/scripts/backup-postgres-encrypted.js` with `OPSC_BACKUP_ACL_MODE` support, preserving ownership/ACL flags when configured.
- `backend/test/postgres-restore-owner-acl.test.js`, which exercises the preserve flag contract and checks schema, relation, sequence and function owners/ACLs, PUBLIC privilege absence, forced RLS and tenant behavior.
- The main ledger's item 48 entry is already `CLOSED`, cites main-bound CI run `48798788599` / job `150030905373`, and explicitly limits the claim to repository/CI scope rather than production recovery certification.

The main test is more complete for product integration and object/function ACL assertions. The branch does, however, exercise a different cross-cluster role/database restoration scenario, so the entire branch cannot yet be classified as duplicate.

## 3. Tests and CI evidence

Branch workflow run:
- Run: [48800007655](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/48800007655)
- Workflow: Backup restore ownership and ACL acceptance, run #8
- Head SHA: `4084909bca5dd4329b463e4cf254c61c592b0a0a`
- Job: `150035194544`, conclusion **success**
- Steps: checkout, acceptance script, artifact upload — all successful.
- Artifact: [backup-restore-ownership-acceptance-48800007655](https://api.github.com/repos/mosamiryamany-hub/opscore-platform/actions/artifacts/16528274193), 606 bytes, SHA-256 `57ef6eeb1cde7d66498809d77ae6952b32f855696048cb44d34212f430eb87aa`, expires 2027-01-10.
- Other runs associated with the same head: OpsCore CI success, CodeQL success, DR operational acceptance success, closure security/observability gates success; Vercel deploy run `48800008237` failed. The deploy failure is not evidence that this acceptance script failed.

Main-bound item-48 evidence:
- Run [48798788599](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/48798788599), job `150030905373`, cited in the main ledger.
- Main ledger says the tested tree was byte-identical to merged main commit `7c53cee`.
- Current main ledger entry states item 48 is `CLOSED`; production recovery certification remains out of scope.

## 4. Security, data and operational review

- Test data is synthetic and containers are disposable; no production/customer database is targeted.
- Workflow permission is `contents: read`; checkout uses `persist-credentials: false`; action references are SHA-pinned.
- The script uses fixed local container names and removes them in an EXIT trap.
- The restore uses `--exit-on-error`; catalog mismatch and unauthorized read/write checks fail the run.
- Remaining correctness gap: the test does not assert restored database owner, function ownership/ACLs, or full role metadata parity.
- No schema migration or rollback concern is introduced.
- No production deployment is configured by this workflow; the push trigger is scoped to main changes to these two paths.

## 5. PR and dependency status

- PR #895 is closed and not merged.
- The branch-specific acceptance workflow and script are absent from main at the comparison SHA.
- The successful branch run has an artifact with a finite retention date. Preserve its URL/digest in this report before any branch deletion.
- No open PR dependency was found for #895. A complete check of all workflow dispatches, external recovery references and branch-specific deployment consumers remains required before deletion.

## 6. Decision

- Cross-cluster role/database acceptance: `UNIQUE_PARTIAL`.
- Main item-48 product implementation/object-level proof: `MAIN_STRONGER`.
- Whole branch: `HOLD_FOR_EVIDENCE` (do not delete yet).
- Recommended action: keep the branch until the cross-cluster acceptance is either strengthened and selectively ported to main, or explicitly retired after a documented review of its unique coverage and artifact retention.
- No merge, ledger edit, closure-state change, pointer rebind or branch deletion was performed.

## 7. Evidence links

- Branch: https://github.com/mosamiryamany-hub/opscore-platform/tree/acceptance/restore-ownership-48-20261211
- Compare: https://github.com/mosamiryamany-hub/opscore-platform/compare/main...acceptance/restore-ownership-48-20261211
- PR #895: https://github.com/mosamiryamany-hub/opscore-platform/pull/895
- Branch CI run: https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/48800007655
- Main CI run: https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/48798788599
- Main implementation test: https://github.com/mosamiryamany-hub/opscore-platform/blob/7124c7992e77a95e8ee3d20df51f1be61e7bd766/backend/test/postgres-restore-owner-acl.test.js
- Main backup implementation: https://github.com/mosamiryamany-hub/opscore-platform/blob/7124c7992e77a95e8ee3d20df51f1be61e7bd766/backend/scripts/backup-postgres-encrypted.js
- Main ledger (read-only reference): https://github.com/mosamiryamany-hub/opscore-platform/blob/7124c7992e77a95e8ee3d20df51f1be61e7bd766/docs/baseline/closure/UNIFIED_CLOSURE_LEDGER_242.json
