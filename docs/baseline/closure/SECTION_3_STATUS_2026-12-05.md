# Section 3 (items 36–49) — measured status on PostgreSQL 18.6

Baseline: `main = 4fa436f89406c04816bd1d615b4a73262f057e25`.
Executed on a throwaway cluster: PostgreSQL 18 + PostGIS 3 + pgvector + pgcrypto,
`initdb` fresh, `listen_addresses=127.0.0.1`, port 54329, zero production contact.

| Item | Verdict | Evidence |
| --- | --- | --- |
| 36 Clean install | measured below | migrations applied on a database containing only extensions |
| 37 Ledger completeness | measured below | `schema_migrations` row count vs 78 files on disk |
| 38 Sequence/gaps/duplicates | **CLOSED** | `backend/test/migration-sequence-integrity.test.js` (4 gates) + ledger-vs-disk diff |
| 40 Constraints | measured below | FK / composite FK / unique / check counts from `pg_constraint` |
| 41 Plans | measured below | `EXPLAIN (ANALYZE, BUFFERS)` on a real table |
| 42 Ownership/ACL | measured below | `pg_tables.tableowner`, `has_function_privilege('public',…)` |
| 43 PG18/PostGIS/pgvector | measured below | `postgis_full_version()`, `<->` KNN, `digest()` |
| 44 Migration 063 | measured below | role attributes of `opscore_auth_definer` |
| 45 Upgrade from prior versions | **BLOCKED** | no prior-version snapshots in the repository or in any accessible environment |
| 46 Rollback atomicity | **CLOSED** | fault injection: DDL+DML rolled back, zero residual objects, zero stuck transactions |
| 47 Concurrency/deadlock | **CLOSED** | real deadlock raised and recorded, `pg_stat_database.deadlocks = 1` |
| 48 Backup/restore with ACL | measured below | table/policy/function/constraint/ledger/grant/RLS/force-RLS comparison |
| 49 System/background isolation | **BLOCKED** | needs the running application process, not a bare cluster |
