# Production Database Acceptance — migrations 088–098

> **2026-12-18 post-merge delta:** Main now includes migration 099, `099_customer_portal_shipment_notifications.sql`, introduced with the shipment-to-portal notification feature. The prior 98/98 reconciliation below predates that migration and is not evidence that the new feature's storage exists in Production.

## Current 099 reconciliation — 2026-12-18

- Main reference at audit: `0b44ee0d6298dab2e455c54d49ffc24369a7772a`; feature commit: `696fec4a9a35359346a3c21da6b9605d6dba8ec3`.
- Read-only Neon query against project `summer-leaf-18448271`, primary branch `br-proud-salad-bcshhdap`, database `opscore_acceptance`: **98** migration rows; latest `098_commerce_order_inbox.sql`; migration 099 rows: **0**.
- The shipped-event consumer and portal order-detail path depend on `public.sc_customer_portal_notifications`, created by migration 099. Until 099 is applied and its checksum/RLS/catalog postconditions are verified, the shipment-notification production path is **NOT ACCEPTED**.
- The protected workflow contract is being amended to accept only the exact pending migration 099 on this already-reconciled Primary, while continuing to verify the 088–098 historical hashes. The workflow also validates the exact project, Primary branch and database before creating a rollback point.
- No production DDL/data writes were performed during this reconciliation. Do not use raw SQL or run the previous 088–098-only workflow contract.

**Current status:** 088–098 = VERIFIED; 099 = PENDING; full Production database acceptance = **OPEN**.

---


> **Current live state (2026-12-18) supersedes the historical 87-row / 11-pending measurement below.** The sections after this addendum preserve the pre-apply history and must not be read as the current migration state.

## Migrations 088–098 applied-and-verified reconciliation — 2026-12-18 (historical detail; the current pending item is 099)

**Migrations 088–098 status:** **98/98 APPLIED_AND_VERIFIED** on Production through `098_commerce_order_inbox.sql`. Migration 099 is the single pending migration and is described at the top of this file. Full production database acceptance remains **OPEN** for backup/PITR operational proof, RPO/RTO certification, and representative workload/query-plan acceptance.

### Source and migration ledger

- Main SHA at live DB evidence capture: `313fb739f68e35c6501ae68db82a86140e908176` (subsequent main change `1dbfc51e7d29fe8fa39234b999999197894c8ed9` was ledger-only and did not alter application or database migration code).
- Protected production migration run: [50112295157](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/50112295157), executed at `c9cbbeb71e4ae9577543a410a6dcf57223b9b32e`.
- The run commit is an ancestor of current `main`; current `main` is six commits ahead; none of those six commits changed PostgreSQL migration files.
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
- No snapshots or Neon branches were deleted, and no production DDL or data was changed during this 2026-12-18 audit.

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

A new Production-source PITR branch was created and marked READY:

- Restored branch: `opscore-current-schema-pitr-acceptance-20261218` (`br-floral-term-bcjo5axp`).
- Neon-recorded effective parent timestamp: `2026-12-18T06:55:54Z`; parent LSN: `0/1C1C5A30`.
- Branch reached READY at `2026-12-18T07:10:38Z`.
- Neon selected `06:55:54Z`, earlier than the requested `07:01:51Z`; provider metadata is the source of truth.
- Both primary and restored branches: 98 migrations, 166 public regular tables, 339 policies, 165 RLS+FORCE RLS tables.
- SHA-256 hashes matched for all rows in `schema_migrations`, `organizations`, `users`, `integration_outbox`, and `audit_log`.
- SHA-256 catalog fingerprints matched for public columns, indexes, constraints, policy definitions, and table owner/RLS/FORCE-RLS metadata.
- Role attributes for `neondb_owner`, `opscore_runtime`, and `opscore_auth_definer` matched.
- Operational workload tables `work_orders`, `sc_items`, `sc_purchase_orders`, and `sc_purchase_order_lines` have 0 rows in both branches.

Machine evidence: [NEON_CURRENT_SCHEMA_PITR_ACCEPTANCE_20261218.json](../ops/evidence/NEON_CURRENT_SCHEMA_PITR_ACCEPTANCE_20261218.json).

This closes current-schema Neon branch-level PITR parity only. It does not establish separate-project application restore, independent B2 restore, Production RPO/RTO, or representative workload/query-plan acceptance. Item 41 remains PARTIAL. Preserve this branch until independent restore evidence is accepted.

### Disaster-recovery operational acceptance — isolated CI environment (2026-12-18)

GitHub Actions run [50246373361](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/50246373361) completed with `DISASTER_RECOVERY_OPERATIONAL_ACCEPTANCE=PASS` on a GitHub-hosted runner using a real Docker daemon, PostgreSQL 18 fixture, named volumes, and a disposable systemd test environment.

- Node recovery suite: 43 passed, 0 failed, 0 skipped.
- Named-volume attachment data and hashes survived container recreation.
- A real PostgreSQL dump and attachment volume were packaged into an authenticated recovery bundle.
- Restore matched the fixture and every attachment SHA-256.
- Wrong-key and checksum/authentication failures preserved the active pointer and previous generation.
- systemd backup failure and watchdog failure each invoked the matching alert unit and fake HTTPS receiver.
- systemd service, checkpoint retention, watchdog, and flock-concurrency checks passed.
- Evidence artifact ID: `17203882075`; SHA-256: `900a658ce011ee4ac2caa3ed079f2c60fc0557e0b1f0561f90d8734e8323817a`.

Machine evidence: [DISASTER_RECOVERY_OPERATIONAL_ACCEPTANCE_20261218.json](../ops/evidence/DISASTER_RECOVERY_OPERATIONAL_ACCEPTANCE_20261218.json).

**Boundary:** this is isolated CI acceptance, not a Production backup/restore. The workflow skipped external B2 upload/readback/restore, and no production RPO/RTO is certified. No production database or external B2 writes were made.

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
- Historical (2026-12-17, superseded by the 2026-12-18 reconciliation): `public.schema_migrations` had 87 rows, latest `087_technician_location_trail_fk_covering_indexes.sql`.
- Repository `main` contains migrations 088–098; **Historical (pre-apply, superseded): eleven migrations 088–098 were pending before run 50112295157. Current status: 088–098 APPLIED_AND_VERIFIED; only 099 is pending.**.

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
3. 088–098 are already applied and verified (98 rows). For migration 099: apply it through the protected Production workflow with owner approval, then re-read `public.schema_migrations` (expected 99 rows) and verify the 099 SHA-256 value.
4. Verify the Production catalog: financial types, FK indexes, supply-chain and authorization tables, FORCE RLS policies, parent-integrity triggers, WMS mappings and commerce inbox.
5. Run production health, release provenance, tenant isolation and recovery checks after deployment.

Migrations 088–098 are applied and verified (ledger item 38 is CLOSED for migration parity; item 41 remains PARTIAL for representative workload/query plans). Migration 099 and full Production database acceptance (backup/PITR operational proof, RPO/RTO, representative workload) remain open/not accepted.

### Migration 099 verification result (record only after execution)

**Status: PENDING — not executed.**

Migration 099 (`backend/sql/postgres/099_customer_portal_shipment_notifications.sql`) has **not** been applied to Production. No verification result exists yet and none is claimed.

This section records the required evidence **only after** the protected Production workflow runs with owner approval:

- Applied-at commit SHA and workflow run ID.
- SHA-256 of `099_customer_portal_shipment_notifications.sql` and the `schema_migrations` row value.
- RLS/FORCE RLS flags and policies on `public.sc_customer_portal_notifications`.
- Indexes created by 099 (names, uniqueness, leading columns).
- Foreign-key relationships to the owning order/organization tables and their covered indexes.
- Read-only post-apply catalog confirmation (expected 99 rows).

Until then: migrations 088–098 = APPLIED_AND_VERIFIED; migration 099 = PENDING; the shipment-to-portal notification production path = NOT ACCEPTED.

## سجل مراجع SHA (حالي مقابل تاريخي)

رأس `main` المرجعي عند هذه المطابقة هو `6d25fcc64687677bfa150a988df036c3cfaa4eba`. كل SHA آخر في هذا الملف هو سجل تاريخي للتشغيل أو النشر الذي أنتجه، ولا يُقرأ كحالة حالية.

| SHA | السياق | التصنيف |
|---|---|---|
| `6d25fcc64687677bfa150a988df036c3cfaa4eba` | main head at reconciliation (current baseline) | CURRENT |
| `6d25fcc64687` | main head at reconciliation (current baseline) | CURRENT |
| `0b44ee0d6298dab2e455c54d49ffc24369a7772a` | line 7: - Main reference at audit: `0b44ee0d6298dab2e455c54d49ffc24369a7772a`; feature commit: `696fec4a9a35359346a3c21da6b9605d6dba8ec3`. | HISTORICAL |
| `696fec4a9a35359346a3c21da6b9605d6dba8ec3` | line 7: - Main reference at audit: `0b44ee0d6298dab2e455c54d49ffc24369a7772a`; feature commit: `696fec4a9a35359346a3c21da6b9605d6dba8ec3`. | HISTORICAL |
| `313fb739f68e35c6501ae68db82a86140e908176` | line 26: - Main SHA at live DB evidence capture: `313fb739f68e35c6501ae68db82a86140e908176` (subsequent main change `1dbfc51e7d29fe8fa39234b999999197894c8ed9`  | HISTORICAL |
| `1dbfc51e7d29fe8fa39234b999999197894c8ed9` | line 26: - Main SHA at live DB evidence capture: `313fb739f68e35c6501ae68db82a86140e908176` (subsequent main change `1dbfc51e7d29fe8fa39234b999999197894c8ed9`  | HISTORICAL |
| `c9cbbeb71e4ae9577543a410a6dcf57223b9b32e` | line 27: - Protected production migration run: [50112295157](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/50112295157), executed at `c9cb | HISTORICAL |
