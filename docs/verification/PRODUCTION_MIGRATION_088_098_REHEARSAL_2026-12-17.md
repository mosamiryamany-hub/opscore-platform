# Production migrations 088–098 — isolated rehearsal evidence

**Measured:** 2026-12-17  
**Repository main at measurement:** `9db666bf45473ad192b113fbc16b8cb3918ee08d`  
**Result:** **REHEARSAL PASS — PRODUCTION NOT APPLIED**

## Scope and isolation

- Neon project: `summer-leaf-18448271` (`opscore-production`).
- Production branch: `br-proud-salad-bcshhdap` (`main`).
- Application database: `opscore_acceptance`.
- Rehearsal branch: `br-square-hall-bcg9ly31` (`opscore-final-migration-rehearsal-20261217`).
- Rehearsal branch parent: Production branch `br-proud-salad-bcshhdap`, at LSN `0/1B743EC0`, parent timestamp `2026-12-17T15:16:37Z`.
- Initial rehearsal migration ledger: 87 rows, latest `087_technician_location_trail_fk_covering_indexes.sql`.
- All 11 SQL files were fetched from repository `main`, applied in order on the isolated PostgreSQL 18 rehearsal branch, one atomic transaction per migration. Each applied filename and SHA-256 was recorded in the rehearsal branch's `public.schema_migrations`.
- No SQL write was made to the Production branch.

## Migration ledger evidence

| Migration | SHA-256 recorded on rehearsal |
|---|---|
| 088_financial_amounts_numeric.sql | `6295b842a087b7ec464591a3b82b3080add996e8dfbe93ced4265835465938f1` |
| 089_foreign_key_covering_indexes_complete.sql | `172d0c143012ff4f9e42aa05ecf8c988a25a07b2027f75ed1b310692fbd9e8b2` |
| 090_supply_chain_customer_marketplace.sql | `e5f302abf51f36c982dfe3c9dcd58c8ddc32d47a7957fbb14d10fdfd2db31130` |
| 091_supply_chain_ledger_reservations_serials.sql | `c7b67eb42a645ca41357450982fa1c2a4847d8ee129fe66c4ad1100977eead9c` |
| 092_supply_chain_force_rls_all.sql | `885b2ab752555a14744234b7e959c23177e60b8a87bcaa875556fc70e7e3c9cd` |
| 093_supply_chain_parent_integrity.sql | `87760b74a06b4bb90d3b7261c947f532db727459e3c804cd2d0640a9f9688dc8` |
| 094_persisted_sector_site_authorization.sql | `76a8ac9d1f67d8f2da8bba8ccaeeddd0a4a6bac0737f53b5c96377ae1be786b0` |
| 095_supply_warehouse_site_binding.sql | `aef6d7cb09f84e39ee3ecd0dced5d74f46ed01429549cfbff84eaa16672a7753` |
| 096_sector_site_authorization_fk_indexes.sql | `0c8d3fba0acb3c9eca46ddf791dea6453ad149dd1788306512c3679c04e90a0e` |
| 097_wms_legacy_parts_mappings.sql | `b4b4848823ebdcf591a3758c6ee2b4d8c0deb62c604910555a7bc216ce5480a4` |
| 098_commerce_order_inbox.sql | `1dbbf69492930bb02c423ffc09c661a257ba8af11022c7247d019dd900196e57` |

Final rehearsal ledger: **98 rows**, latest `098_commerce_order_inbox.sql`, with exactly 11 rows for 088–098.

## Production baseline versus rehearsal — exact FK predicate

On Production before applying 088–098, the migration 089 exact ordered-prefix predicate found 203/296 public FKs covered and 93 uncovered. After 088–098 on the isolated Rehearsal, the same predicate found 400/400 covered and zero uncovered. The Production gaps remain OPEN until the protected workflow applies the migrations and the same live query returns zero.

The Production baseline audit also returned 138/138 application tables with RLS and FORCE RLS, 285 public policies, and zero RLS-enabled public tables without at least one policy. The only public regular relation without RLS is PostGIS extension member `spatial_ref_sys`, not an application tenant-data table.

## Post-migration catalog checks

| Check | Observed | Result |
|---|---:|---|
| Financial amount columns converted to NUMERIC | 4/4 | PASS |
| Uncovered public foreign-key indexes | 0 | PASS |
| Supply-chain tables | 21 | PASS |
| Supply-chain tables with FORCE ROW LEVEL SECURITY | 21/21 | PASS |
| Supply-chain tables with tenant-bound policies | 21/21 | PASS |
| Parent-integrity triggers from 093 | 3/3 | PASS |
| Sector/site authorization tables with FORCE RLS | 3/3 | PASS |
| Warehouse site binding column | present | PASS |
| Sector/site authorization FK indexes from 096 | 8/8 | PASS |
| Legacy WMS mapping/quarantine tables with FORCE RLS | 4/4 | PASS |
| Legacy WMS validation and no-delete triggers | 7 | PASS |
| Commerce integration inbox | FORCE RLS, 2 tenant policies, 2 indexes | PASS |
| Migration SHA-256 fields | 11/11 valid 64-character digests | PASS |

The four financial columns had no existing non-finite values in the rehearsal baseline. Their initial non-null row counts were zero; the migration preflight and resulting NUMERIC catalog checks both passed.

## Production rollback point

Neon rejected creation of a new manual snapshot because the project snapshot limit was reached. No existing snapshot was deleted.

A dedicated no-compute clone was created successfully from the Production branch:

- Branch: `br-soft-paper-bcpy8flr`
- Name: `opscore-pre-088-098-backup-20261217`
- Parent Production branch: `br-proud-salad-bcshhdap`
- Parent LSN: `0/1B7A8F18`
- Parent timestamp: `2026-12-17T15:27:44Z`
- State: `ready`
- Compute: none

Branch protection is unavailable on the current Neon plan. Preserve this branch; do not delete or repurpose it. The protected Production workflow also creates its own rollback point (snapshot or disposable branch) before applying.

## Production-source PITR branch restore probe — PASS

A separate Production-source PITR branch restore probe has now passed:
- Restored branch `br-red-tooth-bcly41c9` (`opscore-pitr-restore-acceptance-20261217`), created from Production branch `br-proud-salad-bcshhdap` at `2026-12-17T15:26:59Z` (parent LSN `0/1B7A8ED8`); Neon reported the restored PostgreSQL 18 branch as READY.
- On both Production and the restored branch, read-only verification returned PostgreSQL 18.7, 87 migration rows through `087_technician_location_trail_fk_covering_indexes.sql`, and zero invalid SHA-256 migration entries.
- The same comparison returned 138 public tables with RLS enabled and 138 with FORCE RLS, on both branches.

This verifies branch-level point-in-time restoration and schema/security posture at that point. It is **not** a full application/data restore acceptance, Production cutover, RPO/RTO certification, or Backblaze B2 test.

## Production remains unchanged

A fresh read after rehearsal confirmed Production `opscore_acceptance` still has **87** migration rows and latest migration `087_technician_location_trail_fk_covering_indexes.sql`. The rehearsal's 11 migrations have not been promoted to Production.

## Required final Production action

Run the repository's protected `.github/workflows/production-migration.yml` workflow with:

- `confirm_primary_migration=I_AUTHORIZE_PRIMARY_MIGRATION`
- `expected_project_id=summer-leaf-18448271`
- `expected_branch_id=br-proud-salad-bcshhdap`
- `database=opscore_acceptance`

The `production-neon` environment approval and a valid GitHub Actions `NEON_API_KEY` are required. The workflow runs the repository migration runner in dry-run mode, creates a rollback point, applies pending migrations, verifies the runner's postconditions, and updates the production HMAC environment. Its required Vercel secrets must also be configured for the final environment update step.

**Acceptance decision:** all 11 migrations are rehearsed and catalog-verified on an isolated PostgreSQL 18 clone. Production database acceptance remains **OPEN** until the protected workflow completes and the live Production ledger/catalog are re-read and verified.
