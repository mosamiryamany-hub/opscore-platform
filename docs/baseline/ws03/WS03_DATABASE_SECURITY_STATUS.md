# WS-03 Database & Security — Status (evidence-bound)

**Main tip at branch cut:** see git parent.  
**Classification:** Confirmed | Implemented | Unverified | Failed | Blocked | Accepted

## A1 — Compose role secret separation

| Check | Result | Evidence |
|-------|--------|----------|
| `app` uses `opscore_runtime` only | **Confirmed** | `backend/docker-compose.self-hosted.yml` |
| `webhook-worker` uses `opscore_worker` only | **Confirmed** | same |
| `migrate` uses `opscore_migrator` only | **Confirmed** | same |
| Superuser password not injected into app/worker/migrate service env | **Confirmed** | static parse |
| Distinct password env vars required | **Confirmed** | compose `${VAR:?}` pattern |
| Automated regression | **Implemented → local Accepted** | `backend/test/self-hosted-compose-role-secret-isolation.test.js` (2/2 pass locally) |

**Not proven in this environment:** live Postgres role ACL after migrate on a clean cluster (requires Docker; **Blocked** here: `docker` binary absent).

## A2–A7 (honest status)

| Gate | Status | Notes |
|------|--------|-------|
| A2 Clean apply of all SQL migrations | **Unverified here** | 76 files `000`–`077` present; CI workflows exist; no local Docker PG |
| A3 Migration ledger integrity | **Unverified here** | Depends on A2 |
| A4 RLS / FORCE RLS inventory | **Partial Confirmed** | Static tests pass (`postgres_rls_static_hardening`); SQL contains ENABLE/FORCE markers; live table counts need PG |
| A5 Tenant A/B behavioral isolation | **Partial** | Multiple unit/integration tests on main; full live dual-tenant HTTP is CI/production-scoped |
| A6 Composite FK cross-tenant | **Implemented tests** | `postgres-tenant-composite-fk.test.js` present |
| A7 SECURITY DEFINER review | **Partial** | ~29 `SECURITY DEFINER` hits in SQL tree; no full adversarial schema-poison suite re-run in this session |

## WS-03 gate decision

**Not Accepted as complete.**  
A1 static isolation is **Accepted**. Remaining A2–A7 require PostgreSQL 18 environment (CI or buyer VPS).
