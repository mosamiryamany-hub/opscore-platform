# Branch 247 — team-1/security-database-closure

- Batch: 013 · Main baseline: `7124c7992e77a95e8ee3d20df51f1be61e7bd766`
- Head: `ee2247e69abd96f46ee7ccf42070d9a98f51f682` · Ahead/behind: **2 / 169** · 7 added files / 270 line changes.
- Classification: **MAIN_STRONGER / DUPLICATE-SUPERSEDED TESTS**.
- PR #859 closed unmerged. Exact-head CI: #48737664514 Closure Security/Observability SUCCESS; #48737664465 DR Operational Acceptance SUCCESS; #48737664632 CodeQL SUCCESS.
- Files add real-PostgreSQL gates for items 14,15,26,29,40,42 plus an acceptance bootstrap. Review of item 14 shows the branch simulates a handler exception in JavaScript; current main's test forces a real PostgreSQL transaction abort via `select 1 / 0` and then verifies pooled-session reuse, which is a stronger adversarial test.
- Branch 248 carries the corresponding later implementation and was merged through PR #863; this branch is superseded by that mainline path.
- Action: do not port wholesale. Keep this branch only as historical provenance; compare each remaining test against the merged #863/main version before any deletion decision.
- Dependencies: disposable PostgreSQL 18 acceptance database and `OPSC_T1_PG_URL`; tests skip without it. CI success does not prove skipped real-DB tests executed.
- No changes to main, PR state, deployment, or closure ledger.