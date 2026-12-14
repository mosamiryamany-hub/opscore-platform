# Batch 006 — Evidence index

| Kind | Location / method |
|---|---|
| Main SHA | `7124c7992e77a95e8ee3d20df51f1be61e7bd766` (API + local `origin/main`) |
| Branch SHA verification | GitHub git ref API + local `git rev-parse` — 20/20 MATCH |
| Ahead/behind | `git rev-list --count main..branch` / `branch..main` |
| File lists | `git diff --name-status main...branch` |
| Blob equality | `git rev-parse ref:path` comparison |
| Per-branch reports | `docs/branch-harvest/batch-006/BRANCH_101_REPORT.md` … `BRANCH_120_REPORT.md` |
| Raw machine inventory | Generated during harvest (not required for promotion) |

**Not claimed as evidence:** CI green on branch tips, test execution results (not run this batch).
