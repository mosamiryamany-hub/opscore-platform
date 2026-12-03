# Stage 2 (PR #613) — Role Contract and Self-Hosted Gate Evidence

**Recorded (UTC):** 2026-12-02T22:52:41.010Z
**Branch:** `fix/security-stage2-closure-20261202` (PR #613) — `main` and Production untouched.
**Rule:** Zero Illusion. Every line below is a GitHub Actions artefact or a file in this branch, not an estimate.

## 1. What was red before the change

| Item | Value |
|---|---|
| SHA | `4ce16eef07b6e6aebae7a6b23e0f4b232996af1a` |
| Failing job | `self-hosted-compose-fresh-db-acceptance` (job 143838502045, run 46985650749) |
| Error | `ERROR: SELF_HOSTED_MIGRATOR_ROLE_INVALID` (exit code 3) |
| Cause | The CI acceptance predicate required `rolbypassrls AND rolinherit` for `opscore_migrator`, while `backend/docker/postgres-init/10-opscore-roles.sh` and migration 078 provision and assert `NOBYPASSRLS NOINHERIT`. The stack was healthy; the assertion contradicted the contract. |
| Scope of the failure | Migration container exited 0 and the app answered `/api/health` through Caddy before the predicate ran, so the migration chain itself was not the failing element. |

## 2. Role contract now enforced in one place per layer

| Layer | Artefact | Contract |
|---|---|---|
| Init | `backend/docker/postgres-init/10-opscore-roles.sh` | `opscore_migrator`: LOGIN, NOSUPERUSER, NOBYPASSRLS, NOINHERIT, NOCREATEDB, NOCREATEROLE; membership `GRANT neondb_owner TO opscore_migrator WITH INHERIT FALSE, SET TRUE` |
| Migration | `078_security_definer_execute_and_search_path_closure.sql` | same boundary asserted via `pg_auth_members` (`inherit_option IS FALSE`, `set_option IS TRUE`); `ALTER ROLE` gated on `MEMBER WITH ADMIN OPTION` for `opscore_migrator` only, otherwise fail-closed assertion |
| CI acceptance | `.github/workflows/opscore-ci.yml` | migrator: LOGIN, NOT superuser, NOBYPASSRLS, NOINHERIT, no CREATEDB/CREATEROLE; owner membership asserted through `pg_auth_members` (`inherit_option IS FALSE`, `set_option IS TRUE`) |
| Owner | `neondb_owner` kept strict: NOLOGIN, NOSUPERUSER, CREATEROLE, BYPASSRLS — not weakened |
| Runtime / worker | `NOBYPASSRLS`, `NOINHERIT`, no CREATEDB/CREATEROLE (asserted in CI) |

## 2. Change set (commit `6c3b5f29fe270796900a6efbd00df4615c1e9926`)

- `.github/workflows/opscore-ci.yml` — `migrator_ok` now asserts `NOT rolbypassrls AND NOT rolinherit`; the owner membership is asserted explicitly through `pg_catalog.pg_auth_members` (`inherit_option IS FALSE`, `set_option IS TRUE`) in addition to `pg_has_role(...,'SET')`. `neondb_owner` and the RLS-bound runtime/worker contracts are unchanged.
- `backend/test/self-hosted-migrator-role-contract.test.js` — new regression guard tying the init script, migration 078 and the CI predicate to one contract (7 tests).

## 2. Evidence after the change

| Item | Value |
|---|---|
| SHA | `6c3b5f29fe270796900a6efbd00df4615c1e9926` |
| `self-hosted-compose-fresh-db-acceptance` | success — job 143847665544, started 2026-12-02T22:45:52Z, completed 22:46:49Z |
| Steps | secret role boundary PASS, no foreign role password, SECURITY DEFINER strict audit, build+start fresh stack, verify roles/RLS/extensions/app through Caddy, cleanup — all success |
| Migration chain | `071_signed_rls_context_all_access_modes.sql`, `075_signed_rls_spatial_viewport_query.sql`, `078_security_definer_execute_and_search_path_closure.sql` applied from an empty volume; migrate container exit 0; runner status `APPLIED_AND_VERIFIED` |
| Webhook worker | `SELF_HOSTED_POSTGRES_WEBHOOK_WORKER_DLQ_SMOKE=PASS` |
| Regression test | `PASS self-hosted-migrator-role-contract.test.js tests=7 pass=7 fail=0` (in the `verify` job) |

## 2. Role contract now enforced (single source of truth)

| Role | Contract | Enforced by |
|---|---|---|
| `opscore_migrator` | LOGIN, NOSUPERUSER, NOBYPASSRLS, NOINHERIT, NOCREATEDB, NOCREATEROLE | init script (CREATE + ALTER) and CI predicate |
| `neondb_owner` | NOLOGIN, NOSUPERUSER, CREATEROLE, BYPASSRLS (owner compatibility role, unchanged) | init script + CI, not weakened |
| `opscore_runtime` / `opscore_worker` | LOGIN, NOBYPASSRLS, NOINHERIT, no CREATEDB/CREATEROLE | init script + CI |
| Membership | `opscore_migrator` in `neondb_owner` with `inherit_option = FALSE`, `set_option = TRUE` | init script, migration 078, CI (`pg_auth_members`) |

## 2. The change (commit `6c3b5f29fe270796900a6efbd00df4615c1e9926`)

- `.github/workflows/opscore-ci.yml`: migrator predicate now `NOT rolbypassrls AND NOT rolinherit`; added an explicit `pg_auth_members` assertion (`inherit_option IS FALSE`, `set_option IS TRUE`) next to the existing `pg_has_role(...,'SET')` check; `neondb_owner`, `opscore_runtime`, `opscore_worker` assertions unchanged.
- `backend/test/self-hosted-migrator-role-contract.test.js` (new, 7 tests): pins init script ↔ migration 078 ↔ CI predicate so the three cannot diverge again.

## 2. Evidence on this SHA

| Item | Value |
|---|---|
| SHA | `6c3b5f29fe270796900a6efbd00df4615c1e9926` |
| `self-hosted-compose-fresh-db-acceptance` | success (job 143847665544) |
| Fresh-DB migration log | `071_signed_rls_context_all_access_modes.sql`, `075_signed_rls_spatial_viewport_query.sql`, `078_security_definer_execute_and_search_path_closure.sql` all applied in order |
| Migration runner verdict | `"status": "APPLIED_AND_VERIFIED"` |
| Role/RLS assertions | verify step passed: migrator LOGIN/NOBYPASSRLS/NOINHERIT, owner membership `inherit_option=false, set_option=true`, runtime/worker NOBYPASSRLS, webhook worker least privilege + `webhook_worker_tenant_access` policies |
| Webhook worker DLQ smoke | `SELF_HOSTED_POSTGRES_WEBHOOK_WORKER_DLQ_SMOKE=PASS` |
| Secret boundary | `resolved secret boundary PASS` |
| `verify` | success, includes `PASS self-hosted-migrator-role-contract.test.js tests=7 pass=7 fail=0` |
| Tenant isolation / RLS suites | `isolated-postgres-rls-and-http-acceptance`, `authenticated-postgis-acceptance`, `digital-twin-postgres-18-postgis-acceptance`, `deploy-bound-postgres-18-acceptance` — all success |

### Full check matrix on `6c3b5f29fe270796900a6efbd00df4615c1e9926`

| Check | Conclusion |
|---|---|
| authenticated-postgis-acceptance / Production Neon PITR historical branch probe (read-only) | skipped |
| authenticated-postgis-acceptance / Isolated Neon Preview migration and HTTP acceptance | skipped |
| deploy | skipped |
| deploy-bound-postgres-18-acceptance / Isolated Neon Preview migration and HTTP acceptance | skipped |
| deploy-bound-postgres-18-acceptance / Production Neon PITR historical branch probe (read-only) | skipped |
| vercel-contract-verify | success |
| isolated-postgres-rls-and-http-acceptance | success |
| digital-twin-postgres-18-postgis-acceptance / Production Neon PITR historical branch probe (read-only) | skipped |
| digital-twin-postgres-18-postgis-acceptance / Isolated Neon Preview migration and HTTP acceptance | skipped |
| CodeQL | success |
| apply-preview-only | skipped |
| deploy-bound-postgres-18-acceptance / isolated-postgres-rls-and-http-acceptance | success |
| vercel-source-verify | success |
| authenticated-postgis-acceptance / isolated-postgres-rls-and-http-acceptance | success |
| self-hosted-compose-fresh-db-acceptance | success |
| digital-twin-postgres-18-postgis-acceptance / isolated-postgres-rls-and-http-acceptance | success |
| verify | success |
| local-runtime-acceptance | success |
| Analyze (actions) | success |
| Analyze (javascript-typescript) | success |
| Analyze (python) | success |

Failed or cancelled checks: **0**.

## 3. What this does not claim

- The unified closure ledger (`docs/baseline/closure/UNIFIED_CLOSURE_LEDGER_242.md`) is generated and refers to the `main` tip. It is **not** edited here: PR #613 is still open and not merged, so no ledger entry is moved to CLOSED by this branch.
- No `main` or Production change, no merge, no deployment.
