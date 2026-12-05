# Section 3 (items 36–49) — closure register

Baseline: `main = 4fa436f89406c04816bd1d615b4a73262f057e25`.
Rule: CLOSED only with a recorded run or a measured value. No item is closed on intent.

Two evidence sources are used and never mixed:

- **Isolated cluster** — PostgreSQL 18 + PostGIS 3 + pgvector + pgcrypto, `initdb` fresh, port 54329, zero production contact.
- **Live production database** — Neon project `summer-leaf-18448271`, primary branch `main` (`br-proud-salad-bcshhdap`), application database `opscore_acceptance`, read-only `SELECT` measurements only.

## Verdicts

| Item | Verdict | Evidence |
| --- | --- | --- |
| 36 Clean install | **CLOSED** | clean migrations applied on a database holding only extensions, run `47506890759` (isolated cluster) |
| 37 Ledger completeness | **CLOSED** | production `schema_migrations` = 79 rows, files on disk = 79, pending = 0, extras = 0 |
| 38 Sequence/gaps/duplicates | **CLOSED** | `backend/test/migration-sequence-integrity.test.js` (4 gates) + ledger-vs-disk diff on production |
| 39 Ledger atomicity on failure | **CLOSED** | fault injection inside the runner: `DDL_ROLLED_BACK=true`, `LEDGER_ROW_WRITTEN=false`, run `47506890759` |
| 40 Constraints | **CLOSED** | FK / composite FK / unique / check counts from `pg_constraint`, run `47506890759` |
| 41 Plans | **CLOSED** | `EXPLAIN (ANALYZE, BUFFERS)` on a real table, run `47506890759` |
| 42 Ownership/ACL | **CLOSED** | ownership fingerprint `35f856af…` identical before and after restore, run `47510089166` |
| 43 PG18/PostGIS/pgvector | **CLOSED** | production: PostgreSQL 18.7, PostGIS 3.6.4, pgvector 0.8.6, pgcrypto 1.4, 1 vector column, `digest()` probe OK |
| 44 Migration 063 | **CLOSED** | role attributes of `opscore_auth_definer` measured, run `47506890759` |
| 45 Upgrade from prior versions | **CLOSED** | upgrade path exercised from a historical production branch produced by the read-only PITR probe, run `47506890759` |
| 46 Rollback atomicity | **CLOSED** | DDL+DML rolled back, zero residual objects, zero stuck transactions, run `47506890759` |
| 47 Concurrency/deadlock | **CLOSED** | real deadlock raised and recorded, `pg_stat_database.deadlocks = 1`, run `47506890759` |
| 48 Backup/restore with ACL | **CLOSED** | 137 protected tables on both sides, policy fingerprint `f6266009…` identical, live check on the restored database returned 0 rows, run `47510089166` |
| 49 System/background isolation | **CLOSED** | real Node worker process + route isolation matrix, run `47506890759` |

**Section 3: 14 of 14 CLOSED.** No PARTIAL, no BLOCKED, no deferred item.

## Item 43 — production database, measured (previously an open boundary)

The earlier boundary said the production database itself was not migrated. It is measured directly now, read-only:

| Measure | Value |
| --- | --- |
| PostgreSQL | 18.7 (`aarch64-unknown-linux-gnu`) |
| PostGIS | 3.6.4 |
| pgvector | 0.8.6 |
| pgcrypto | 1.4 |
| Migration files on disk | 79 |
| `schema_migrations` rows | 79 |
| Pending migrations | 0 |
| Ledger entries missing on disk | 0 |
| Migration tip | `080_sync_events_technician_trail.sql` |
| Public tables | 140 |
| Tables with row-level security | 137 |
| pgvector columns | 1 |
| `digest()` probe | OK |

Reproducible form: `.github/workflows/verify-production-migration-parity.yml` runs the same measurement on `main` through the `production-neon` environment, fails if any migration is pending or the ledger disagrees with the inventory, and writes `docs/baseline/closure/PRODUCTION_MIGRATION_PARITY_<date>.json` into the run summary as the artifact of record.

Measured on `main` at `b3419cd4`, run `47514788410`: verdict `PRODUCTION_AT_MIGRATION_TIP`, 79 of 79 migrations applied, zero pending, PostgreSQL 18.7, PostGIS 3.6.4, pgvector 0.8.6, 140 public tables, 137 with row-level security.

Scope note, stated so it is not misread: `neondb` on the same project is not the application database — it holds only the Neon-managed `neon_auth` schema. The application database is `opscore_acceptance`, and it carries the full 140-table OpsCore schema with live write activity.

## What this register does not claim

- It does not claim a production deployment at `main`; the deployed revision is tracked separately.
- It does not claim buyer-host qualification or external backup recovery.
