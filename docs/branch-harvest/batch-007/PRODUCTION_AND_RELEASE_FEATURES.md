<!-- Batch 007 — documentation only. Generated from git objects; no product change. -->
# Batch 007 — Production, release, CI and closure

## Closure ledger branches (133, 134, 135, 136*, 138, 139, 140)

Seven branches rewrite `UNIFIED_CLOSURE_LEDGER_242.json`. Measured state at each head:

| Head | CLOSED | PARTIAL | OPEN | BLOCKED | vs main |
|---|---|---|---|---|---|
| main `7124c799` | **234** | **0** | **0** | **8** | — |
| 133 `ead8f05f` | 77 | 29 | 64 | 72 | -157 CLOSED |
| 134 `8c825d72` | 95 | 11 | 64 | 72 | -139 CLOSED |
| 135 `fe0b2f2e` | 95 | 11 | 64 | 72 | -139 CLOSED |
| 138 `4717b32b` | ledger-only, patch-equivalent | | | | superseded |
| 139 `df55cfa5` | ledger-only, patch-equivalent | | | | superseded |
| 140 `f921c737` | ledger-only, +102/-33 | | | | superseded |

**All seven are behind main.** Any merge would regress the closure record. Per the brief, the ledger was **read only**; no item status was edited and no closure was declared.

## Production migration — branch 137

| Check | Finding |
|---|---|
| Migration added | `backend/sql/postgres/087_technician_location_trail_fk_covering_indexes.sql` |
| On main? | **yes** — the ladder 085, 086, 087, 088, 089, 090, 091, 092 is present on main (E-23) |
| Index correctness | not re-executed (no PostgreSQL 18 here); the file's presence on main means the migration already shipped |
| Ledger side | closes items 38 and 45 in a stale ledger — superseded |

## Release evidence and testing evidence — 138, 139, 140

All three are `git cherry` `-` (patch-equivalent to main) and touch only ledger files plus nothing else. They are one closure pass, counted once in the matrix. The claims they encode (release-workflow evidence, isolated restore-and-upgrade drill, environment protection and workflow permissions) are **not re-verified** by this harvest — they are recorded as existing ledger statements, no more.

## CI and workflow branches (126, 130, 131)

| Branch | Behaviour | On main? | Risk |
|---|---|---|---|
| 126 | explicit `preview_branch` input so acceptance binds to a named Neon branch | **no** (`preview_branch` absent from main) | edited workflows moved 519 commits |
| 130 | `OPSC_BASE_REF` from `github.event.before` / PR base so regression tests get a merge-base | **yes** (7 main files) | none |
| 131 | explicit-approval gate before Neon Demo writes; fresh Compose acceptance allowlist | **partial** (33/40 lines) | gate not isolatable on main — `UNVERIFIED` |

## SBOM and licensing — branch 132

4 files, +546/-515, dominated by a regenerated `opscore-v0.11.62.cyclonedx.json`. Main carries a later regeneration (18/20 lines verbatim). **FULLY_ON_MAIN**; merging would roll the SBOM backwards.

## What this batch does *not* say about production

* No production deployment was inspected, triggered or modified.
* No live Neon/Vercel/B2 mutation was performed.
* `main` was re-read after the push to confirm it did not move because of this batch.
