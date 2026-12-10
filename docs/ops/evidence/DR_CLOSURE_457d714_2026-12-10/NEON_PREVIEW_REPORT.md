# Neon Preview / `neondb_owner` report — SHA `457d714`

## 1. The reported fix does not work as committed (reproduced)

Commit `dedb726` ("Neon Preview bootstrap creates the migration role when absent", #810) replaced the assumption that `neondb_owner` exists on every preview branch with a discover-or-create step:

```sql
CREATE ROLE neondb_owner WITH LOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE;
```

The **same step** then verifies the migration owner and requires `rolbypassrls`, `rolcreatedb` and `rolcreaterole` to be true. A role created by the statement above fails that verification immediately.

Reproduction on a fresh cluster (roles `opscore_owner`, `opscore_runtime`, `opscore_app`; no `neondb_owner` — exactly the fresh-branch state), running the workflow's own extracted SQL as `opscore_owner`:

```
ERROR:  PREVIEW_MIGRATION_OWNER_PRIVILEGES_INVALID
CONTEXT:  PL/pgSQL function inline_code_block line 27 at RAISE
neondb_owner:bypassrls=false
```

So on the case the fix targets, the failure moves from `role "neondb_owner" does not exist` to `PREVIEW_MIGRATION_OWNER_PRIVILEGES_INVALID`. The migration runner has the same requirement (`MIGRATION_ROLE_NOT_ALLOWED` when `rolbypassrls` is false).

## 2. Fix applied

`.github/workflows/apply-preview-migrations.yml`:

```sql
CREATE ROLE neondb_owner WITH LOGIN NOSUPERUSER BYPASSRLS CREATEDB CREATEROLE;
```

This is the capability set the same workflow verifies and the same set the historical Neon owner role carries; `NOSUPERUSER` is preserved. `backend/test/preview-migration-workflow-guard.test.js` was updated to assert the created role satisfies the verification contract (it previously asserted the broken `NOBYPASSRLS` form).

## 3. Post-fix proof (local simulation of a fresh preview branch)

```
neondb_owner_before=0
BOOTSTRAP_PASS                                  # workflow SQL, run as opscore_owner
neondb_owner:login=true:super=false:bypassrls=true:createdb=true:createrole=true
```

Migrations executed **as that role** against a fresh PostGIS database (target class `test`, owner role `neondb_owner`):

```
dry run: status=DRY_RUN_PASS, pending_count=84, serverVersion 18.7
apply:   status=APPLIED_AND_VERIFIED, applied=18 (this pass), total=84,
         tip=084_transaction_only_signed_rls_context.sql,
         target={database: opscore_acceptance, role: neondb_owner},
         control_plane_restrictive_policy_gap_count=0
```

Raw: `raw/preview-role-migration-dryrun.json`, `raw/preview-role-migration-apply.json`.

Fixture note (not an application defect): the first apply attempt stopped at migration 068 with `OPSC_LEGACY_APP_ROLE_ADMIN_OPTION_REQUIRED` because the simulated `opscore_app` role was created with PostgreSQL's default `INHERIT`; the real self-hosted init and the preview workflow both use `NOINHERIT`. After matching that contract the ledger applied cleanly.

## 4. Live Neon Preview gate — NOT EXECUTED

Items 205 (Neon preview acceptance) and 206 (Neon PITR) remain **BLOCKED**. A live run needs, at minimum:

- `NEON_API_KEY` (Neon console → Account settings → API keys),
- `NEON_ORG_ID`, plus the project/branch/database identity inputs the workflow resolves,
- the Vercel project connection metadata the workflow cross-checks.

None of these exist in this sandbox (`/run/base44/app.env` contains only `RENDER_SERVICE_ID`). No Neon API call, branch operation, snapshot or PITR was attempted, and no local result above is presented as Neon evidence.
