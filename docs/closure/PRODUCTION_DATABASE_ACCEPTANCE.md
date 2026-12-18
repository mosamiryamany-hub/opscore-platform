# Production Database Acceptance — migrations 088–098

> **Current live state (2026-12-18) supersedes the historical 87-row / 11-pending measurement below.** The sections after this addendum preserve the pre-apply history and must not be read as the current migration state.

## Current live reconciliation — 2026-12-18

**Current status:** Production migrations are **98/98 APPLIED_AND_VERIFIED**. Full production database acceptance remains **OPEN** for backup/PITR operational proof, RPO/RTO certification, and representative workload/query-plan acceptance.

### Source and migration ledger

- Current `main`: `313fb739f68e35c6501ae68db82a86140e908176`.
- Protected production migration run: [50112295157](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/50112295157), executed at `c9cbbeb71e4ae9577543a410a6dcf57223b9b32e`.
- The protected run commit remains an ancestor of current `main`; the later commits did not change PostgreSQL migration files.
- Live read-only query on Neon project `summer-leaf-18448271`, primary branch `br-proud-salad-bcshhdap`, database `opscore_acceptance`: `public.schema_migrations` contains **98 rows**, latest `098_commerce_order_inbox.sql`.
- Migrations 088–098 have **11/11 exact SHA-256 matches** against the repository release checksum manifest.
- Full manifest comparison found 85 exact historical checksum matches and 13 historical checksum drifts. The protected migration run explicitly reconciled all 13 through `legacy-checksum-drift-catalog-equivalence-verified` or `legacy-checksum-drift-forward-repair-verified`; its log ends with `APPLY_OK status=APPLIED_AND_VERIFIED`. These are not permission to rewrite old migration files or manually alter the ledger.

### Current production catalog

Read-only execution of the exact migration-089 foreign-key coverage predicate returned **400/400 covered, 0 uncovered**.

- Public regular tables: **166**.
- RLS enabled and FORCE RLS enabled: **165/165**.
- Public RLS policies: **339**.
- RLS-enabled public tables without a policy: **0**.
- The sole public regular table without RLS is `spatial_ref_sys`, owned by `cloud_admin` and confirmed as a PostGIS extension member; it is not an application tenant-data table.

### PITR and backup boundary

- The Production-source PITR branch probe `br-red-tooth-bcly41c9` remains READY; it was created from the primary branch at `2026-12-17T15:26:59Z`. The earlier probe verified branch-level PostgreSQL/schema/security state.
- This is **not** a full application/data restore acceptance, proof of restored ownership/ACLs across the application, or production RPO/RTO certification.
- The primary branch has no configured snapshot schedule in the current schedule inspection. The latest manual snapshot visible in the project inventory is dated 2026-12-10.
- Preserve the no-compute pre-migration rollback branch `br-soft-paper-bcpy8flr`; do not delete or repurpose it.
- No snapshots, primary branch, production DDL, or production data were changed. A later Neon hygiene pass deleted only three stale non-primary branches (`vercel-dev`, `opscore-closeout-rehearsal-20261216`, and `opscore-v7-nonprod-snapshot-restore-20261215`); none was the primary, pre-migration rollback, or PITR evidence branch. After adding the current-schema PITR evidence branch below, the project inventory contains 8 active branches.

### PITR branch restore — read-only data/security comparison (2026-12-18)

The existing PITR branch `br-red-tooth-bcly41c9` was inspected directly. Neon reports it was created from primary branch `br-proud-salad-bcshhdap` at parent timestamp `2026-12-17T15:26:59Z`, and reached READY at `2026-12-17T15:45:52Z` (18m53s from the selected recovery point to branch readiness).

Read-only comparison of `opscore_acceptance` on the primary and restored branch found:

| Measure | Primary (current) | PITR branch |
|---|---:|---:|
| Migration rows | 98 | 87 |
| Public tables | 166 | 139 |
| Public policies | 339 | 285 |
| Tables with RLS + FORCE RLS | 165 | 138 |
| Organizations | 194 | 194 |
| Users | 194 | 194 |
| Integration outbox rows | 254 | 254 |
| Audit log rows | 304 | 304 |

- All 285 policies on the PITR branch exist on current primary with identical definitions; current primary has 54 additional policies from the later migrations.
- The roles `neondb_owner`, `opscore_runtime`, and `opscore_auth_definer` exist on both branches with matching inspected role flags.
- The `opscore_security` schema owner is `opscore_auth_definer` on both; `public` is owned by `pg_database_owner`.
- The inspected `organizations`, `users`, `integration_outbox`, `audit_log`, and `schema_migrations` tables have matching owners, RLS/FORCE RLS flags, and ACLs across both branches.

This is real Neon PITR branch recovery with preserved data counts and the inspected security/ACL state. It is **not** a full application restore into a new project, an independent B2 restore, or a current-schema migration acceptance: the PITR branch correctly represents the earlier 87-migration recovery point. The 18m53s measurement is branch readiness only, not application RTO. RPO certification remains unmeasured because no incident cutoff/approved recovery objective was supplied.

### Current-schema PITR restoration — read-only parity acceptance (2026-12-18)

A second, current-schema PITR branch was created from the Production primary and marked READY:

- Restored branch: `opscore-current-schema-pitr-acceptance-20261218` (`br-floral-term-bcjo5axp`).
- Source: primary branch `br-proud-salad-bcshhdap`, PostgreSQL 18, database `opscore_acceptance`.
- Neon-recorded effective parent timestamp: `2026-12-18T06:55:54Z`; parent LSN: `0/1C1C5A30`.
- Branch created and marked READY at `2026-12-18T07:10:38Z`.
- The requested recovery timestamp was `07:01:51Z`, but Neon recorded `06:55:54Z` as the effective parent timestamp. The evidence therefore reports the provider-recorded timestamp, not the requested timestamp.
- Read-only comparison returned 98 migration rows, 166 public regular tables, 339 public policies, and 165 tables with both RLS and FORCE RLS on **both** primary and restored branch.
- Row counts matched: organizations 194, users 194, integration outbox 254, audit log 304. The inspected operational workload tables (work orders, supply-chain items, purchase orders, and purchase-order lines) each contained 0 rows on both branches.
- PostgreSQL SHA-256 hashes matched exactly for every row in `schema_migrations`, `organizations`, `users`, `integration_outbox`, and `audit_log`.
- SHA-256 catalog fingerprints matched exactly for public columns, indexes, constraints, RLS policy definitions, and table owner/RLS/FORCE-RLS metadata.
- The role attributes for `neondb_owner`, `opscore_runtime`, and `opscore_auth_definer` matched on both branches.

Machine-readable evidence: [NEON_CURRENT_SCHEMA_PITR_ACCEPTANCE_20261218.json](../ops/evidence/NEON_CURRENT_SCHEMA_PITR_ACCEPTANCE_20261218.json).

This closes the **current-schema Neon branch-level PITR parity test**. It does not close a separate-project application restore, independent Backblaze B2 restore, production RPO/RTO certification, or representative workload acceptance. The branch READY timestamp is provider branch readiness, not application RTO. Item 41 remains PARTIAL because the core operational tables are empty and no representative production workload/query-plan acceptance exists. Preserve this branch as current-schema PITR evidence until the independent restore evidence is accepted.

### Representative workload and query-plan boundary

- `pg_stat_statements` / `pg_stat_monitor` are not installed, so there is no production query-history evidence for representative workload ranking.
- Database size is approximately **33 MB**. Current row counts include: organizations 194, users 194, work orders 0, supply-chain items 0, purchase orders 0, purchase-order lines 0, integration outbox 254, audit log 304.
- Read-only `EXPLAIN (FORMAT JSON)` probes showed: `work_orders` uses a sequential scan plus sort; `sc_items` uses `idx_sc_items_catalog`; `sc_purchase_orders` uses `idx_sc_po_org_status`; `integration_outbox` uses `idx_integration_outbox_status_created`.
- These plans are diagnostic only: the core operational tables are empty and no representative production workload was available. No `EXPLAIN ANALYZE`, load test, or production write was run. Item 41 therefore remains **PARTIAL**.

### CI evidence is not production certification

Main-push run [50212195727](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/50212195727) reported `CALLER_BOUND_TENANT_MATRIX=PASS routes=384` and `CALLER_BOUND_LOGICAL_RESTORE=PASS tables=167`; the same log explicitly reports `PRODUCTION_TENANT_AND_NEON_PITR_CERTIFICATION=false`. These are isolated CI acceptance results, not a substitute for the production restore and workload evidence above.

---

Status: **REHEARSAL PASS / PRODUCTION NOT ACCEPTED**.

## Live Production measurement

- Neon project: `summer-leaf-18448271` (`opscore-production`).
- Primary branch: `br-proud-salad-bcshhdap`.
- Application database: `opscore_acceptance`.
- Production `public.schema_migrations`: **87 rows**, latest `087_technician_location_trail_fk_covering_indexes.sql`.
- Repository `main` contains migrations 088–098; **11 migrations remain pending on Production**.

## Live Production catalogue audit — read-only

Measured on 2026-12-17 against Production branch `br-proud-salad-bcshhdap`, database `opscore_acceptance`:

- Public regular tables: **139**. **138** have both RLS enabled and FORCE RLS enabled. The only public regular relation without RLS is `spatial_ref_sys`, owned by `cloud_admin` and confirmed as a PostGIS extension member; it is not an application tenant-data table.
- Public RLS policies: **285**. There are **0** RLS-enabled public tables without at least one policy.
- Public foreign keys: **296**. Applying the exact acceptance predicate from migration 089 (valid, ready, live, non-partial, non-expression B-tree whose leading key columns match the FK columns in the same order) gives **203 covered / 93 uncovered** on Production.
- On the isolated PostgreSQL 18 Rehearsal after migrations 088–098, the same exact predicate returns **400 / 400 covered, 0 uncovered**.

The 93 Production gaps are therefore not waived by the rehearsal. They are the explicit reason the ordered migration 089 remains pending on Production. No Production DDL or data was changed by this catalogue audit.

## Isolated PostgreSQL 18 rehearsal — completed

All 11 migration files were applied in order on the isolated branch `opscore-final-migration-rehearsal-20261217` (`br-square-hall-bcg9ly31`), cloned from the Production branch at LSN `0/1B743EC0`.

The rehearsal completed with 98 migration ledger rows through `098_commerce_order_inbox.sql`. Catalog verification passed:

- 4/4 financial amount columns are NUMERIC; no non-finite values were present in the rehearsal baseline.
- 0 uncovered public foreign-key indexes.
- 21/21 supply-chain tables have FORCE RLS and tenant-bound policies.
- 3/3 parent-integrity triggers are present.
- 3/3 sector/site authorization tables have FORCE RLS.
- Warehouse site binding is present.
- 8/8 migration-096 authorization FK indexes are present.
- 4/4 legacy WMS mapping/quarantine tables have FORCE RLS; all 7 validation/no-delete triggers are present.
- Commerce integration inbox has FORCE RLS, two tenant policies and both expected indexes.
- All 11 migration ledger checksums are valid SHA-256 values.

Full evidence, branch identity, migration hashes and catalog results: [PRODUCTION_MIGRATION_088_098_REHEARSAL_2026-12-17.md](../verification/PRODUCTION_MIGRATION_088_098_REHEARSAL_2026-12-17.md).

## Rollback point

Neon rejected a new manual snapshot because the project snapshot limit was reached; no existing snapshot was deleted. A dedicated no-compute clone was created and is READY:

- Branch: `opscore-pre-088-098-backup-20261217`
- ID: `br-soft-paper-bcpy8flr`
- Parent: Production branch `br-proud-salad-bcshhdap`
- Parent LSN: `0/1B7A8F18`
- Parent timestamp: `2026-12-17T15:27:44Z`

The current plan does not support protected Neon branches. Preserve this backup branch; do not delete or repurpose it. The official protected workflow also creates a rollback point before applying.

A separate Production-source PITR branch restore probe has now passed:
- Restored branch `br-red-tooth-bcly41c9` (`opscore-pitr-restore-acceptance-20261217`), created from Production branch `br-proud-salad-bcshhdap` at `2026-12-17T15:26:59Z` (parent LSN `0/1B7A8ED8`); Neon reported the restored PostgreSQL 18 branch as READY.
- On both Production and the restored branch, read-only verification returned PostgreSQL 18.7, 87 migration rows through `087_technician_location_trail_fk_covering_indexes.sql`, and zero invalid SHA-256 migration entries.
- The same comparison returned 138 public tables with RLS enabled and 138 with FORCE RLS, on both branches.

This verifies branch-level point-in-time restoration and schema/security posture at that point. It is **not** a full application/data restore acceptance, Production cutover, RPO/RTO certification, or Backblaze B2 test.

## Safe Production execution gate

The repository's `.github/workflows/production-migration.yml` remains the supported Production path. It requires:

- Explicit `I_AUTHORIZE_PRIMARY_MIGRATION` confirmation.
- Exact project ID `summer-leaf-18448271`, primary branch ID `br-proud-salad-bcshhdap`, and database `opscore_acceptance`.
- The `production-neon` environment approval and a working GitHub Actions `NEON_API_KEY`.
- Dry-run/precondition checks, rollback point, ordered application and post-apply verification.
- Vercel release/HMAC secrets for the final production environment update step.

The isolated rehearsal does not substitute for the protected Production run. No Production DDL or data writes were performed.

## Acceptance criteria

1. Run the protected workflow with the exact inputs above and obtain environment approval.
2. Confirm the workflow reports successful application and postconditions for all pending migrations.
3. Re-read Production `public.schema_migrations` and verify all 98 migrations and matching SHA-256 values.
4. Verify the Production catalog: financial types, FK indexes, supply-chain and authorization tables, FORCE RLS policies, parent-integrity triggers, WMS mappings and commerce inbox.
5. Run production health, release provenance, tenant isolation and recovery checks after deployment.

Until those conditions pass, ledger items 38 and 41 remain PARTIAL and Production database acceptance remains **NOT ACCEPTED**.
