# Clean-install reproduction — 2026-12-06 (measured)

Environment: PostgreSQL 18 (isolated cluster, TLS verify-full), PostGIS, pgvector, pgcrypto, citext, uuid-ossp, btree_gist, pg_trgm.

Raw psql loop over `backend/sql/postgres/*.sql`: 68 ok / 11 failed. Root cause: **no migration file in the repository
creates `public.schema_migrations`** — the project runner does. Files 046, 049, 057 therefore fail on a bare psql loop
(`public.schema_migrations is required before migration 046`). This is a property of the loop, not of the chain.

Second, independent cause: `059_runtime_system_table_policy_and_privilege_alignment.sql` contains a hard-coded
`neondb_owner` role reference, which cannot resolve outside Neon.

Role-assertion guards reject installs whose role attributes differ from the expected topology; those are design
assertions, not defects.

Matrix and restore/fault/concurrency results: see the accompanying evidence files.
