# Branch 254 — test/mobile-sync-live-replay-conflicts-20261210

- Batch: 013 · Main baseline: `7124c7992e77a95e8ee3d20df51f1be61e7bd766`
- Head: `4c47b6213d8e0a35b58881bbae9bb51120b7bb06` · Ahead/behind: **1 / 177**.
- Classification corrected after current-main audit: **MAIN_STRONGER / SUPERSEDED SECTION 7 COVERAGE**.
- Current main's `docs/closure/team-3/01-prior-mobile-implementation-audit.md` explicitly states that replay-conflict coverage from this branch landed through the Section 7 suite and that no new code is needed.
- Direct comparison of the branch's shared `backend/test/postgres-commercial-acceptance-http.test.js` against main shows main has a newer acceptance harness: opt-in MapLibre/browser setup, safe dynamically reserved loopback port, and updated screenshot/color verification. The branch file is an older copy and must not replace main's file.
- No live replay-conflict runtime or physical-device acceptance is inferred from the branch CI runs. Main's Section 7 suite and docs are authoritative.
- Action: no port. Preserve only as historical provenance until the global dependency sweep is complete; no deletion approval in this pass.
- No main, PR, deployment, or closure ledger changes were made by this harvest.
