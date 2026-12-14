<!-- Batch 007 — documentation only. Generated from git objects; no product change. -->
# Batch 007 — Evidence index

Every row below is a command that was executed against real git objects in this batch. Nothing here is inferred from a branch name or a commit subject.

| ID | Branch | Command | Result |
|---|---|---|---|
| E-01 | all | `git ls-remote origin refs/heads/main` | `7124c7992e77a95e8ee3d20df51f1be61e7bd766` |
| E-02 | all | `git ls-remote origin refs/heads/<b>` × 20 | 20/20 match the assignment |
| E-03 | all | `git rev-list --count main..<sha>` | 191 unique commits total |
| E-04 | all | `git rev-list --left-right --count main...<sha>` | per-branch ahead/behind in `BRANCH_INVENTORY.md` |
| E-05 | all | `git cherry main <sha>` | 179 patch-unique, 9 patch-equivalent |
| E-06 | all | `git diff --stat main...<sha>` | 85 distinct files, +3125 / -1958 |
| E-07 | all | `git grep -F <line> <main>` over 40 sampled added lines per branch | content-presence column |
| E-08 | 122,129,124 | `git cat-file -e <main>:<path>` | `signed-context-readiness.js` missing; `candidate-evidence-storage.js` missing; `postgres-ssl-config.test.js` missing |
| E-09 | 136,137,127,125 | `git cat-file -e <main>:<path>` | `webhook-verify.js`, `outbox-atomicity.test.js`, `087_…sql`, `license-file-pattern.test.mjs`, `ui-browser-accessibility-policy.test.js` all present |
| E-10 | 121 | `git grep -c OPSC_BACKUP_ACL_MODE <main>` | 5 files (branch: 2) |
| E-11 | 126 | `git grep -c preview_branch <main>` | 0 files (branch: 2) |
| E-12 | 130 | `git grep -c OPSC_BASE_REF <main>` | 7 files (branch: 5) |
| E-13 | 122 | `git grep -c OPSC_RELEASE_PROOF_MODE <main>` | 5 files (branch: 12) |
| E-14 | 133/134/135 | `git show <sha>:…LEDGER_242.json` → counts | 77/29/64/72, 95/11/64/72, 95/11/64/72 |
| E-15 | main | same read | CLOSED 234 / PARTIAL 0 / OPEN 0 / BLOCKED 8, 242 items |
| E-16 | 133/134/135 | `git diff 133 134`, `133 135`, `134 135` | 20 files / 20 files / 2 files |
| E-17 | 137–140 | 6 pairwise `git diff` | see `DUPLICATES_AND_OVERLAPS.md` §2 |
| E-18 | 125 | `node --test backend/test/ui-browser-accessibility-policy.test.js` (branch worktree) | 5 tests / 5 pass / 0 fail |
| E-19 | 127 | `node --test scripts/__tests__/license-file-pattern.test.mjs` | 5/5 pass |
| E-20 | 129 | `node --test backend/test/candidate-evidence-storage.test.js` | 2 tests / **0 pass / 2 fail** |
| E-21 | 136 | `node --test backend/test/outbox-atomicity.test.js` | 4/4 pass |
| E-22 | 122 | `node --test backend/test/signed-context-readiness.test.js` | 3/3 pass |
| E-23 | main | `git ls-tree --name-only main backend/sql/postgres/` | 085–092 present (incl. 087, 090, 091, 092) |
| E-24 | main | `git ls-tree -r --name-only main \| grep branch-harvest` | empty — no harvest tree on main |
| E-25 | refs | `git ls-remote --heads origin \| grep harvest` | `harvest/inventory-20261214`, `harvest/batch-006-docs` (flat `harvest` impossible) |

## Evidence not obtained (stated, not implied)

| Missing | Why | Effect on conclusions |
|---|---|---|
| CI conclusion per branch head (19/20) | only local git + five executed tests; reading 20 CI histories was outside the time budget | none of these branches is called green anywhere in this batch |
| PostgreSQL 18 execution for 121 and 137 | no Docker and no PG18 in this environment (`docker=NO`, `docker.sock=ABSENT`) | restore-proof and index claims are marked "present on main", not "re-validated" |
| End-to-end self-hosted run for 122 | not runnable here | F7-003 stays a candidate, never "complete" |
| Contents of batch-001..006 feature matrices | 113 KB register read only at its head | cross-batch Feature-ID reuse is deferred, disclosed in `DUPLICATES_AND_OVERLAPS.md` §4 |
| Exact identity of 123's single doc file vs main's copy | sampled 39/40 lines, no full-file diff | F7-005 marked `FULLY_ON_MAIN` on content evidence with that residual noted |
