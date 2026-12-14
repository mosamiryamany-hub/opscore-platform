<!-- Batch 007 — documentation only. Generated from git objects; no product change. -->
# Batch 007 — Restore, owner ACL, self-hosted and enterprise control

## Restore and owner ACL — branch 121

| Check | Finding | Evidence |
|---|---|---|
| Ownership preserved across restore | Test asserts it; the file **already exists on main** | E-08/E-09 |
| ACL boundary (`GRANT`/`REVOKE`) preserved | `OPSC_BACKUP_ACL_MODE=preserve` documented in the script; symbol in **5** main files vs 2 on branch | E-10 |
| Default is ACL-stripped | Branch comment states `--no-owner --no-acl` remains the default so a restore into a differently provisioned cluster still succeeds | diff hunk on `backup-postgres-encrypted.js` |
| Tenant isolation during restore | Not asserted by this branch; item 48 scope is ownership/ACL/RLS preservation | branch report §3 |
| Executed here? | **No** — requires PostgreSQL 18 | `DEPENDENCIES_AND_RISKS.md` §2 |

Verdict: **F7-001 FULLY_ON_MAIN**, **F7-002 MAIN_STRONGER**. Nothing to harvest; the branch is a 144-commit-older snapshot whose only distinctive content is already on main.

## Self-hosted signed context — branch 122

| Check | Finding | Evidence |
|---|---|---|
| Readiness resolver exists | `backend/src/signed-context-readiness.js` — **absent from main** | E-08 |
| Its tests | 3/3 pass on branch head | E-22 |
| Self-hosted mode detection | `isSelfHosted()` reads `OPSC_RELEASE_PROOF_MODE`; the same variable exists on main in 5 files | E-13 |
| Fail-closed gating | requires both `OPSC_SIGNED_TENANT_CONTEXT_SELF_HOSTED_ENABLED` **and** `OPSC_REQUIRE_SIGNED_TENANT_CONTEXT=true` | diff hunk |
| Least-privilege migrator bootstrap | commit `ad82e5b3`, covered by `924fea62` | branch report §1 |
| Integration with mainline | branch is only **1** commit behind main — freshest in the batch | E-04 |
| End-to-end self-hosted run | **not performed** | not runnable here |

Verdict: this is the single strongest candidate in batch 007. It is still **unmerged, unproven end-to-end, and not closed**.

## Enterprise control systems — branch 123

| Check | Finding | Evidence |
|---|---|---|
| Deliverable | one documentation file, +109 lines, defining three control systems and their acceptance | E-06 |
| On main? | yes — the file exists on main and 39/40 sampled lines are verbatim | E-07 |
| Build enforcement | none; it is a design document | n/a |

Verdict: **FULLY_ON_MAIN**. The architecture is documented; no new mechanism is proposed by the branch that main lacks.

## Self-hosted runtime acceptance — branch 124

Branch 124 carries the Compose acceptance work for buyer delivery. 6 of its 9 added files are already on main; the three residuals are listed under `UNIQUE_FEATURES.md`. Because it is 605 commits behind and re-adds `backup-postgres-encrypted.js`, it is **not** a merge candidate in any form.
