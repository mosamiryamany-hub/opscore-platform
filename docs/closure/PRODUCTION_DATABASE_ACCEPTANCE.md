# Production Database Acceptance — migrations 088–098

Status: **NOT ACCEPTED — NO PRODUCTION MIGRATION RUN IN THIS CLOSURE PASS**.

## Live measurement
- Neon project: `summer-leaf-18448271` (`opscore-production`).
- Primary branch: `br-proud-salad-bcshhdap`.
- Application database: `opscore_acceptance`.
- Read-only catalog measurement: `public.schema_migrations` contains **87 rows**, latest `087_technician_location_trail_fk_covering_indexes.sql`.
- Repository main contains migrations 088 through 098, so **11 migrations are pending**.

## Pending migration files
1. `088_financial_amounts_numeric.sql`
2. `089_foreign_key_covering_indexes_complete.sql`
3. `090_supply_chain_customer_marketplace.sql`
4. `091_supply_chain_ledger_reservations_serials.sql`
5. `092_supply_chain_force_rls_all.sql`
6. `093_supply_chain_parent_integrity.sql`
7. `094_persisted_sector_site_authorization.sql`
8. `095_supply_warehouse_site_binding.sql`
9. `096_sector_site_authorization_fk_indexes.sql`
10. `097_wms_legacy_parts_mappings.sql`
11. `098_commerce_order_inbox.sql`

## Safe execution gate
The repository's `.github/workflows/production-migration.yml` is the supported path. It requires:
- explicit `I_AUTHORIZE_PRIMARY_MIGRATION` confirmation,
- exact project ID, primary branch ID and application database,
- `production-neon` environment approval and a working `NEON_API_KEY`,
- rollback snapshot/branch before rehearsing and applying,
- dry-run/precondition checks and post-apply ledger/catalog verification.

No direct SQL write to Production was performed. The migration runner was not bypassed. A dry run against a three-table local fixture is not a substitute for a genuine 087-state Production baseline.

## Acceptance criteria
- Restore or verify a genuine 087 baseline and rehearse all 11 migrations in order.
- Confirm every tenant-context prerequisite and precondition without disabling RLS.
- Approve and run the official protected migration workflow.
- Verify migration filenames/checksums, schema objects, RLS policies, indexes and application health after apply.
- Record rollback readiness and exact run/artifact evidence.

Until those conditions are met, item 38 remains PARTIAL and item 41 remains PARTIAL for production workload/query-plan certification.
