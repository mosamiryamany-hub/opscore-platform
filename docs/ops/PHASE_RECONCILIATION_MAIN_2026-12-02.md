# OpsCore phase reconciliation — 2026-12-02

## Scope and safety boundary

This reconciliation is bound to the live `main` SHA:

`cac6b6e2d212e706efcd34d807e167fa96479989`

It is an evidence addendum, not a release certificate. No source code, production environment, secrets, deployments, or `main` branch were changed by this audit. This document is being added on `audit/phase-reconciliation-main-20261202`.

## Canonical 242-item ledger at current main

The machine-readable file `docs/baseline/closure/UNIFIED_CLOSURE_LEDGER_242.json` was fetched from the exact main SHA above and parsed. It contains 242 items with these authored statuses:

| Status | Count |
|---|---:|
| CLOSED | 2 |
| PARTIAL | 23 |
| OPEN | 150 |
| BLOCKED | 67 |
| **Total** | **242** |

These counts are the current canonical ledger values. They supersede neither missing runtime evidence nor the need to revalidate each row; the ledger itself warns that rebinding does not upgrade statuses.

### Per-phase counts from the same JSON file

| Phase | CLOSED | PARTIAL | OPEN | BLOCKED | Total |
|---:|---:|---:|---:|---:|---:|
| 1 | 0 | 5 | 7 | 0 | 12 |
| 2 | 2 | 11 | 10 | 0 | 23 |
| 3 | 0 | 0 | 9 | 5 | 14 |
| 4 | 0 | 0 | 0 | 32 | 32 |
| 5 | 0 | 0 | 0 | 19 | 19 |
| 6 | 0 | 0 | 10 | 2 | 12 |
| 7 | 0 | 0 | 16 | 3 | 19 |
| 8 | 0 | 0 | 12 | 0 | 12 |
| 9 | 0 | 2 | 14 | 0 | 16 |
| 10 | 0 | 0 | 12 | 0 | 12 |
| 11 | 0 | 0 | 18 | 0 | 18 |
| 12 | 0 | 2 | 13 | 0 | 15 |
| 13 | 0 | 1 | 14 | 0 | 15 |
| 14 | 0 | 2 | 15 | 6 | 23 |
| **Total** | **2** | **23** | **150** | **67** | **242** |

## Material discrepancy found

PR #609 is an open Draft documentation PR. Its Markdown reconciliation describes a different tally (8 CLOSED / 27 PARTIAL / 143 OPEN / 64 BLOCKED), while the canonical JSON ledger committed to current `main` contains 2 CLOSED / 23 PARTIAL / 150 OPEN / 67 BLOCKED. The PR description had also circulated a third tally (3 / 32 / 143 / 64). These are inconsistent representations and must not be combined.

Decision: use the exact-main JSON values above as the machine-readable baseline for this audit. Do not update the JSON status fields solely from a Markdown summary or from PR/branch evidence. PR #609's draft report is not merged and is not a replacement for the canonical main ledger.

## Current main checks

At the exact main SHA:

- OpsCore CI run [46930732422](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/46930732422): completed SUCCESS.
- Vercel workflow run [46930732413](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/46930732413): completed FAILURE.
- The commit combined-status endpoint returned an empty status list. This is not evidence that all required checks passed.

Comparison from `c9b3a5cc21990997cfa89a1e8625bb0a1170d076` to current main `cac6b6e2d212e706efcd34d807e167fa96479989` reports 2 commits ahead and 12 changed paths. The change set includes the sequential Neon PITR/recovery collector, its tests, self-hosted PostgreSQL Docker configuration, mobile lock/package metadata, SBOM files, inventory, and ledger-related documentation. The compare result is not a substitute for re-running all checks on current main.

## High-risk live PR state — evidence must remain SHA-scoped

| PR | Current head SHA | State / base | Live evidence observed | Verdict |
|---:|---|---|---|---|
| #613 tenant pool / SECURITY DEFINER | `5eaaa0360d86c4de2bceb08c4c78f0f9d9c07f3f` | Open, non-Draft, base main | Self-hosted Docker acceptance FAILURE; OpsCore CI FAILURE; Vercel FAILURE; combined GIS/Contact Center PG18 acceptance SUCCESS; preview migrations SKIPPED | Not closed. Migration 071 failed with SQLSTATE 42501; logs include ownership failure on `opscore_current_tenant`. |
| #614 B2 credentials acceptance | `793afc4f764aec025d8617db71ba87a3bfa07213` | Open, base main | No workflow run was returned for this current head SHA | Not closed. A successful B2 probe on another run/head cannot be attached to this current head without exact run metadata binding. |
| #615 Android preview APK | `839970211b0d7acd2932c9214a2e6f463c07918d` | Open Draft, base `opscore/stage7-stage8-20261202` (not main) | OpsCore CI SUCCESS; Android Preview APK run 46976508366 was IN_PROGRESS at audit poll | Not closed. No completed artifact, device install, or upgrade proof captured. This PR is not targeting main. |

## Current open work inventory

- GitHub search returned 41 open PRs in this repository.
- GitHub search returned 8 open issues.
- These are inventory counts at the audit poll, not a claim that every PR is independently necessary or that every issue maps one-to-one to a ledger row.

## Phase-level disposition

The 242-item ledger shows that the dominant blockers are concentrated in:
- Phase 4 backup/recovery/off-host storage: 32 BLOCKED.
- Phase 5 self-hosted/customer installation: 19 BLOCKED.
- Phase 7 mobile/PWA/device validation: 16 OPEN and 3 BLOCKED.
- Phase 14 final integration/buyer acceptance: 15 OPEN, 6 BLOCKED, 2 PARTIAL.

Do not call a phase complete because its source implementation exists, a preview job passed, or a provider probe succeeded. A phase closes only when all required items have exact-commit evidence, required jobs are green without critical skips, and any external acceptance dependency is satisfied.

## Next execution order

1. Fix #613's PostgreSQL function ownership/migration defect on its current branch; rerun the full same-head matrix and verify no required job is skipped.
2. Complete #615 build and inspect the generated APK artifact; then perform the owner's physical Pixel 4a Android 14 clean install and upgrade test. Keep #127 open until the device result and upgrade-preservation evidence are recorded.
3. Re-run #614 B2 acceptance on its exact current head, then test the actual encrypted paired backup and restore flow (including attachment payloads) rather than treating a provider credential probe as recovery qualification.
4. Reconcile the #581/#585/#586/#593/#607 backup dependency chain on one frozen candidate SHA; execute fault-injection, restore and post-restore integrity checks.
5. Refresh the 242-row ledger against the resulting exact candidate SHA only after the above evidence is available. Keep main and Production untouched until explicit approval.

## Commercial decision

**HOLD — not ready for buyer delivery.** This audit produced a versioned evidence addendum on a separate branch only. It did not merge any PR, alter main, deploy Vercel Production, mutate Neon Production, change secrets, or certify a release.


## Additional root-cause inspection — PR #613

The failing run log was traced to the exact migration source on PR head `5eaaa0360d86c4de2bceb08c4c78f0f9d9c07f3f`.

Observed sequence in `backend/sql/postgres/071_signed_rls_context_all_access_modes.sql`:
1. Migration starts a transaction.
2. It executes `SET LOCAL ROLE opscore_auth_definer` to create/replace the SECURITY DEFINER verifier.
3. It then executes plain `RESET ROLE`.
4. Immediately afterwards it `CREATE OR REPLACE FUNCTION` for `public.opscore_current_tenant()`, `opscore_current_user()`, `opscore_access_mode()`, and `opscore_is_privileged()`.

The self-hosted role bootstrap in `backend/docker/postgres-init/10-opscore-roles.sh` grants `neondb_owner` membership to `opscore_migrator` with SET but not INHERIT, and explicitly documents that PostgreSQL `RESET ROLE` returns to `session_user` (`opscore_migrator`). The migration runner initially performs `SET ROLE neondb_owner`, but that effective role is lost at the migration's `RESET ROLE`.

The log's concrete failure is `must be owner of function opscore_current_tenant` (SQLSTATE 42501) while applying migration 071. This is consistent with the migration returning to the migrator login, which has schema CREATE permission but is not the owner of the pre-existing function it is replacing.

### Root-cause verdict

**Confirmed source-level role-context defect in migration 071 for the self-hosted execution path.** This is not merely an audit script failure. The failure happens before migration 078 can close the SECURITY DEFINER EXECUTE allowlist.

### Safe repair direction (not yet applied)

After the scoped verifier creation, restore the migration's configured owner role—not the session login—before replacing the public helper functions. The implementation must use the migration runner's validated `opscore.fn_owner` contract (or an equally explicit target-aware owner contract), avoid hardcoding a hosted-only role assumption, and keep the transaction-local scope. Add a regression test that proves:
- authenticated migrator login is non-superuser, NOBYPASSRLS, NOINHERIT;
- migrator can SET ROLE to the configured migration owner;
- after creating the verifier and returning from `opscore_auth_definer`, helper replacement executes as the configured migration owner;
- runtime and worker cannot SET/INHERIT the migration-owner role;
- both clean-install and upgrade-from-pre-071 paths pass on PostgreSQL 18.

No SQL migration or role policy was changed in this audit. The proposed repair is not considered implemented until same-head Docker acceptance, PostgreSQL 18 migration tests, RLS tenant isolation tests, and the strict SECURITY DEFINER audit all pass.

