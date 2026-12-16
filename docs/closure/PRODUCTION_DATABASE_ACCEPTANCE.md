# Production Database Acceptance — migrations 088–093

Status: **NOT ACCEPTED**. Dry run inconclusive; Production untouched.

## Committed migration set on main (SHA-256, computed)

```
6295b842a087b7ec464591a3b82b3080add996e8dfbe93ced4265835465938f1  088_financial_amounts_numeric.sql
172d0c143012ff4f9e42aa05ecf8c988a25a07b2027f75ed1b310692fbd9e8b2  089_foreign_key_covering_indexes_complete.sql
e5f302abf51f36c982dfe3c9dcd58c8ddc32d47a7957fbb14d10fdfd2db31130  090_supply_chain_customer_marketplace.sql
c7b67eb42a645ca41357450982fa1c2a4847d8ee129fe66c4ad1100977eead9c  091_supply_chain_ledger_reservations_serials.sql
885b2ab752555a14744234b7e959c23177e60b8a87bcaa875556fc70e7e3c9cd  092_supply_chain_force_rls_all.sql
87760b74a06b4bb90d3b7261c947f532db727459e3c804cd2d0640a9f9688dc8  093_supply_chain_parent_integrity.sql
```

Sequence: gaps exist after 005 → 009, after 031 → 031b, after 081 → 081a; highest migration = 093.

## Dry run performed (PostgreSQL 18.7, local 127.0.0.1:54329)

Base database `opscore_clean` was cloned to `opscore_088to093`, then 088–093 applied in order with `ON_ERROR_STOP=1`.

| Migration | Result |
|---|---|
| 088 | FAIL `MIGRATION_088_REQUIRED_FINANCIAL_COLUMN_MISSING: estimate_lines.unit_price` |
| 089 | OK |
| 090 | FAIL `OPSC_SUPPLY_TENANT_CONTEXT_REQUIRED` |
| 091 | FAIL `OPSC_SUPPLY_LEDGER_TENANT_CONTEXT_REQUIRED` |
| 092 | OK (no-op, dependent objects absent) |
| 093 | FAIL `relation "public.sc_stock_reservations" does not exist` |

## Honest interpretation — this is NOT proof the migrations are broken

Two defects in the test harness, not necessarily in the migrations:

1. `opscore_clean` contains only **3 tables** (`select count(*) from information_schema.tables where table_schema='public'` = 3). It is not a real 087-state database, so `estimate_lines` and the rest of the domain schema do not exist. 088 then fails its own precondition check, correctly.
2. 090 and 091 refuse to run without a tenant-context GUC (`OPSC_SUPPLY_TENANT_CONTEXT_REQUIRED`). That is a deliberate fail-closed guard, not a bug. 093 depends on objects 090/091 create, so it fails as a downstream consequence.

To close this properly the dry run must be repeated on a database restored from the Production 087 state with the tenant-context GUC set per the operator's contract. That was not possible here: the Neon API returned `HTTP 400` on `GET /api/v2/projects` in the prior measurement round, and no Production dump is available in this environment.

## Migrate vs. rebuild — comparison

| Criterion | Migrate existing Production (088→093) | Rebuild new database |
|---|---|---|
| Data preservation | In-place, no export/import | Requires verified dump + restore |
| Reversibility | Per-migration rollback scripts exist for some, not all | Old database stays intact until cutover |
| Risk of partial state | Real — 088 fails mid-chain if preconditions differ | Lower, cutover is atomic |
| Blocks release until | A real 087 baseline is available | A verified restore drill passes |
| Recommendation | **Preferred only after** a real 087 baseline dry run passes end-to-end | Fallback if any migration cannot be made idempotent |

No migration was executed against Production. No Production credential was used in this round.
