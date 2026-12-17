# Production Database Acceptance — migrations 088–098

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
