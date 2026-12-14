# Branch 252 — test/item53-54-postgres18-archive-acceptance-20261212

- Batch: 013 · Main baseline: `7124c7992e77a95e8ee3d20df51f1be61e7bd766`
- Head: `85a10ff70918d15dd116dad34f9ffc96f906616c` · Ahead/behind: **2 / 101**.
- Classification corrected after direct current-main tree review: **MAIN_STRONGER / INTEGRATED**.
- Branch introduced `.github/workflows/backup-archive-acceptance.yml` and `tests/backup-archive-acceptance.sh`. Both paths now exist on current main. Direct file comparison:
  - Shell harness: branch and main are identical except main adds one explanatory comment that the proof must be rebound to the resulting main SHA.
  - Workflow: main retains the same workflow and adds `tests/team1-concurrent-pg-dump-acceptance.sh` to the pull-request path filter.
- Current main has dedicated archive acceptance run **#48989812886 SUCCESS** documented in `docs/closure/items/PARTIAL25_CLOSURE_EVIDENCE_2026-12-12.md`, including PostgreSQL 18 execution for item 53 (invalid bytes despite pg_dump exit 0 rejected by pg_restore, no artifact published) and item 54 (genuine empty custom archive listed/restored, zero user tables). The same evidence package records the run's exact proof SHA as `27796f61d9563c629b1590499be94eb2568a4b46`.
- Main's closure ledger currently records items 53 and 54 as CLOSED with current-main acceptance evidence. No branch-only product capability remains.

## Source-level test limits retained

The harness exercises a real PostgreSQL 18 container for an empty-database custom archive and invalid-archive rejection. It uses the floating major image tag `postgres:18`, not an immutable image digest. The positive path does not exercise a populated database through the complete production encryption pipeline. These are test-scope limitations, not reasons to retain the old branch as a feature source.

## Decision

No extraction or transplant is required. The branch's useful harness has been integrated and expanded on main. Classify as **MAIN_STRONGER / INTEGRATED**; preserve only as historical provenance until the global branch dependency audit is complete. Do not delete the branch in this harvest pass.
