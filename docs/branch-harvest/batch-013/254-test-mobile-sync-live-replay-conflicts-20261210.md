# Branch 254 — test/mobile-sync-live-replay-conflicts-20261210

- Batch: 013 · Main baseline: `7124c7992e77a95e8ee3d20df51f1be61e7bd766`
- Head: `4c47b6213d8e0a35b58881bbae9bb51120b7bb06` · Ahead/behind: **1 / 177** · 1 modified test file / 117 line changes.
- Classification: **UNIQUE_PARTIAL (ACCEPTANCE TEST CANDIDATE) / HOLD_FOR_TEST_DIFF**.
- Exact-head runs: #48647299965 Closure Security/Observability SUCCESS; #48647299952 DR Operational Acceptance SUCCESS; #48647299981 CodeQL SUCCESS.
- The only current merge-base path delta is `backend/test/postgres-commercial-acceptance-http.test.js`. Its branch copy is an older test harness revision than main in several safety/setup areas (main has explicit opt-in browser-map configuration and additional isolated acceptance setup). Branch ancestry includes offline cache isolation work and rebase commits, but this branch head's remaining unique value is limited to test assertions in the HTTP acceptance suite.
- No live replay-conflict runtime evidence or mobile-device run was independently established in this harvest.
- Action: do not transplant the old test file. Review its 117-line test delta against main and selectively port only assertions that remain absent; execute against disposable PostgreSQL and mobile sync test fixtures.
- Dependencies: PostgreSQL disposable acceptance URL, signed tenant context, mobile offline queue/sync, user/org scope, browser test prerequisites.
- No changes to main, PR state, deployment, or closure ledger.