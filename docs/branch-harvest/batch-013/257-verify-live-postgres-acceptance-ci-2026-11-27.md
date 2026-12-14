# Branch 257 — verify/live-postgres-acceptance-ci-2026-11-27

- Batch: 013 · Main baseline: `7124c7992e77a95e8ee3d20df51f1be61e7bd766`
- Head: `df6fed1070001fcaa43c165b8ee509464589758b` · Ahead/behind: **28 / 573** · 14 changed paths / 959 line changes.
- Exact-head runs: #46439905156 Combined GIS/Contact Center PostgreSQL 18 Acceptance SUCCESS; #46439904888 Vercel SUCCESS; #46439904895 OpsCore CI FAILURE.
- **Classification refined: UNIQUE_PARTIAL (direct-connection guard/test candidate) / MAIN_STRONGER OVERALL / HISTORICAL CI.**

## Mainline parity and the narrow candidate

Current main is materially newer across the broad CI/workflow/server/test surface. The branch's changed `digital-twin-postgres-live.yml`, `opscore-ci.yml`, release runner, server, HTTP acceptance test and tenant-isolation matrix must not replace current main.

One narrow difference is worth retaining for review:
- Branch `backend/scripts/validate-postgres-acceptance-target.js` explicitly rejects hostnames containing `-pooler` with `OPSC_PG_ACCEPTANCE_POOLER_HOST_FORBIDDEN`; current main validates exact expected-host equality and production markers but does not explicitly reject a pooler hostname.
- Branch adds `backend/test/validate-postgres-acceptance-target.test.js`, which includes a direct-connection/pooler rejection case. It also tests `opscore_matrix_test`, which is no longer in current main's accepted database set and must not be copied as-is.
- Because current acceptance setup requests non-pooled Neon connection URIs, an explicit pooler rejection is a plausible defense-in-depth test/guard. Retain only this small candidate for review against the current workflow's actual connection contract; do not port the branch's broader validator or allowlist.

## Stale and unsafe-to-reuse components

- `scripts/ci_neon_postgres_acceptance.py` hardcodes Neon project `sweet-union-58466913` and parent branch `br-muddy-pine-bbrexgxx`; these are historical identifiers and must not be reused as current environment configuration.
- `backend/scripts/verify-ci-acceptance-spatial-schema.js` also hardcodes the old project ID and a migration-074-specific schema contract. It is not a current acceptance source of truth.
- `backend/scripts/ci-seed-tenant-context-key.js` uses an old production host marker and a historical key-seeding flow. Do not run it or transplant it without a fresh target-identity and secret-handling review.
- Branch OpsCore CI run #46439904895 failed. The successful GIS acceptance and Vercel runs do not erase that failure or establish current-main acceptance.
- Current main's tenant-isolation matrix has evolved beyond the branch and includes persisted notification isolation; branch matrix must not replace it.

## Decision

Preserve only the **pooler-host rejection guard/test idea** as a selective candidate. Revalidate it against current-main connection URI behavior and adapt tests to the current two-database allowlist before any future change. No full branch transplant; all other content is superseded or stale. Retain branch as historical provenance until the global dependency/PR/workflow sweep is complete; not deletion-approved here. No main, PR, deployment or closure-ledger changes were made.
