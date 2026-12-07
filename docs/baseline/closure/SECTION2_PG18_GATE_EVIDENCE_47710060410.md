# Section 2 live PostgreSQL 18 gate evidence

| Field | Value |
|-------|-------|
| Workflow run | [47710060410](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/47710060410) |
| Commit exercised | `889a0ef8ddec0b212ca0261f3be9447e28b68c72` |
| Branch | `recovery/section2-tests-and-branch-matrix-20261206` (PR #758) |
| Workflow | OpsCore CI → digital-twin-postgres-18-postgis-acceptance / isolated-postgres |
| Result | **10/10 pass**, 0 fail, 0 skip under `OPSCORE_REQUIRE_LIVE_DB=1` |
| Verified at (matrix) | 2026-12-06T22:31:41.589Z |

## Item outcomes (not commercial CLOSED)

### Item 21 — RLS + FORCE RLS catalog
- **Live status:** PASSED-LIVE (repository/CI evidence only)
- **Measurement:** 139 application tables; **138** with RLS + FORCE RLS; **1** without RLS: `opscore_security.context_hmac_keys`
- **Boundary proof:** that table is unreachable by `opscore_app` and `opscore_runtime` (no SELECT/DML privileges)
- **Do not promote to ledger CLOSED** until FORCE RLS coverage decision for `context_hmac_keys` is recorded as a formal security boundary (see ADR) and any remaining sensitive tables are re-audited on production Neon

### Item 22 — application role privileges
- **Live status:** PASSED-LIVE
- **Roles present in isolated deployment:** `opscore_app`, `opscore_runtime`
- **Proven:** no superuser, no bypassrls, no createrole, no createdb
- **DDL denial:** live `SET ROLE` + `CREATE TABLE` rejection where impersonation possible; otherwise catalog ownership + **CREATE schema privilege = 0**
- **Not created in this deployment:** `opscore_worker`, `opscore_migrator` — gate reads live role set, does not invent roles
- **Do not promote to CLOSED** until production/runtime inventory confirms which of worker/migrator exist in each target environment and holds the same flags

### Item 26 — PUBLIC EXECUTE surface
- **Live status:** PASSED-LIVE
- **Measurement:** 24 application-owned functions; **0** with PUBLIC EXECUTE
- **Extension surface printed:** postgis/vector/pgcrypto/plpgsql counts as evidence, not blanket exceptions for app-owned functions
- **Do not promote to CLOSED** until CREATE-on-schema and non-EXECUTE privilege classes are included in the same production-bound audit

## Binding rule
This document binds run **47710060410** exclusively to commit **889a0ef8…**. Later PR commits require a new green isolated run before claiming the same 10/10 on a newer SHA.
