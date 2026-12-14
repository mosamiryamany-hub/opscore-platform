# Branch 077 — closure/team-2-final-20261212

## Snapshot
- Repository: `mosamiryamany-hub/opscore-platform`
- Verified branch head: `ab3903785a4c1dddf809ce2ec7f5d04bee2e00b7`
- Main baseline: `7124c7992e77a95e8ee3d20df51f1be61e7bd766`
- Merge base: `8e64ebef8848aedcb958f9404bd4b5c172676e8b`
- Branch ahead / behind main: 10 / 109
- Commits ahead: 10; full SHA enumeration including merge commits remains an open gap.
- Changed paths: 7; added 2, modified 5, removed 0.
- PR / CI: No PR matched exact head; no PR-event runs returned.

## Complete changed-path inventory returned by compare
- `.github/workflows/self-hosted-local-acceptance.yml` — modified; +11/-0
- `backend/src/server.js` — modified; +4/-1
- `backend/test/team2_item89_health_fail_closed.test.js` — added; +47/-0
- `docs/baseline/closure/UNIFIED_CLOSURE_LEDGER_242.json` — modified; +33/-31
- `docs/baseline/closure/UNIFIED_CLOSURE_LEDGER_242.md` — modified; +9/-9
- `docs/closure/team-2/FINAL_RECOVERY_RESILIENCE_2026-12-12.md` — added; +77/-0
- `tests/self-hosted-local-acceptance.sh` — modified; +151/-0

## Content-level findings
Seven changed paths: self-hosted-local-acceptance workflow, backend server.js, new team2_item89_health_fail_closed test, protected ledger JSON/MD, Team 2 resilience report, and self-hosted acceptance shell script. The branch /api/health route returns HTTP 503 when db.ping fails; main at the same baseline returns HTTP 200 with status=degraded and ok=false. The new test is absent from main. This is a concrete health-check semantic regression candidate worth extracting minimally (503 + focused test), but the branch's entire server.js is older and main contains many later capabilities; do not transplant the file wholesale. No exact-head CI or PR evidence was returned, so candidate is not yet accepted.

## Preliminary disposition
`KEEP_EXTRACT / UNIQUE_PARTIAL — ITEM 89 HEALTH FAIL-CLOSED`

## Remaining verification
- Commit graph enumeration is complete; continue the remaining content, artifact and dependency checks.
- Validate every evidence artifact and checksum; tie to exact build/device/workflow run and expiry.
- Finish security, permissions, dependency and external deployment checks.
- Run the missing exact-head/mobile/device acceptance gates as applicable; do not infer acceptance from PR CI.
- Re-read live refs before final sign-off.

Scope: inventory only; no main, closure ledger, PR, branch ref, deployment or artifact modified.

Status: `FIRST_PASS_RECORDED — SECOND_PASS_PENDING`.


## Commit enumeration — first-parent ancestry
The GitHub commits collection was read from the branch head through the recorded merge-base; all 10 first-parent commits were returned, and the merge-base was found. Ordered oldest to newest:
- 9ab59b21b7c455734d7e80a99aecee77e0620c1e — resilience scenarios for items 64/65/66/79/80/89
- d768cab58d4d0189d21c5fc93e3c33baddcd9e84 — run installer from its own directory and constrained target
- a2717c7a7bd8168bb3cf37f2a005b194ea4bcded — constrain backup target and count attempt artifacts
- 57429e6a002b4ccade4f75f997660e942cb05329 — pipefail empty bundle handling
- 7a9ca5cb98c9677aee6c718154ff0c9782cff280 — interrupted backup file-size limit
- cdea0f9daa3bd9374ec4462321d838184602d980 — locate actual published concurrent bundle
- 58303c0a31eacfc71c588c171555b1893d4627ff — installer/env directory alignment
- c0df1f1f297c4cd38ceb855756006c1d86265058 — unavailable bundle recorded as skipped, not pass
- 8a5a21877a5f913c404e75dde65b020bc821498f — health endpoint returns 503 on DB probe failure
- ab3903785a4c1dddf809ce2ec7f5d04bee2e00b7 — delivery report
The health fix is a real unique code change on this branch and must be extracted/reviewed selectively. PR/push-event workflow queries for this exact head returned no runs. This list is first-parent ancestry; compare API ahead count is 10. No secondary merge-parent history was required for this branch (all commits listed have one parent).


## Second-pass code/test review
The branch's `backend/test/team2_item89_health_fail_closed.test.js` does not start the backend or issue an HTTP request. It reads `backend/src/server.js` as text and asserts regexes over the health-route block; it also regex-checks the Dockerfile and readiness test. This is useful source-contract coverage but not a runtime health endpoint acceptance test. Before extraction, add a route-level HTTP test with a failing database probe, assert status 503 and JSON body, assert healthy status 200, and run container healthcheck behavior. The branch server.js itself is older than main; transplant only the narrowly reviewed 503 branch, not the entire file.
The exact branch head returned zero PR-event and zero push-event workflow runs. The test's own comments describe the operational rationale (container healthcheck/reverse proxy/uptime monitor can misclassify 200 degraded as healthy), but that rationale still needs runtime validation.


## Commit SHA inventory — branch API history (complete first-parent chain)
Compare ahead count equals the number of commits listed; merge-base was located and no merge commits were present in this chain.

1. `9ab59b21b7c455734d7e80a99aecee77e0620c1e`
2. `d768cab58d4d0189d21c5fc93e3c33baddcd9e84`
3. `a2717c7a7bd8168bb3cf37f2a005b194ea4bcded`
4. `57429e6a002b4ccade4f75f997660e942cb05329`
5. `7a9ca5cb98c9677aee6c718154ff0c9782cff280`
6. `cdea0f9daa3bd9374ec4462321d838184602d980`
7. `58303c0a31eacfc71c588c171555b1893d4627ff`
8. `c0df1f1f297c4cd38ceb855756006c1d86265058`
9. `8a5a21877a5f913c404e75dde65b020bc821498f`
10. `ab3903785a4c1dddf809ce2ec7f5d04bee2e00b7`


## Second-pass exact route and test review — 2026-12-14
Live refs re-read: main `7124c7992e77a95e8ee3d20df51f1be61e7bd766`; branch head `ab3903785a4c1dddf809ce2ec7f5d04bee2e00b7`. Direct extraction of the `/api/health` route confirms the only behavioral delta in that route: on `db.ping()` exception, main returns HTTP 200 with `ok:false,status:'degraded'`; branch returns HTTP 503 with the same body fields. Healthy and no-ping paths remain HTTP 200. The branch test is source-text/regex based: it does not boot the server, force a DB probe failure, issue HTTP requests, or assert a live response. It checks Dockerfile healthcheck and a readiness polling source pattern. Therefore the code delta is real and narrowly scoped, but test evidence is not runtime acceptance. Extraction gate: add a route-level HTTP integration test for healthy and failing DB probe, verify actual status/body and container healthcheck, then run exact-head CI and independent review. No change to main or ledger.


## Additional second-pass: optional resilience drill versus stronger current-main acceptance

The branch's other unique delta is not only the 503 health route. It adds a `resilience` workflow input and an optional shell section for items 64/65/66/79/80/89. The current main workflow has no `resilience` input, but its 730-line acceptance script is materially longer than this branch's 544-line version and already has a more complete mandatory item-89 fault matrix (isolated ENOSPC, DNS failure, captured DB-IP outage, app network disconnect/recovery) plus a real authenticated post-restore customer/work-order create-and-readback transaction. Thus the branch's optional harness is not a stronger replacement for the main harness.

Specific defects/limitations in the branch-only drill:
- Item 79 uses `ulimit -f 64` and correctly records SKIP if the runner does not actually interrupt the backup; it does not restore a resulting concurrent-write bundle and verify the concurrent rows are present in that restored snapshot.
- Item 65 ignores individual writer failures with `|| true`; it only checks that some rows are present in the live DB after backup, not that the backup snapshot is internally consistent.
- The `ORPHANS` SQL probe joins `pg_class` on `false` and filters `p.id IS NULL`, so it cannot detect the intended orphan condition.
- Item 66 counts database names matching a prefix; it does not verify the retained database is the expected pre-restore generation.
- Item 64 kills the background wrapper PID after a fixed sleep, without proving the actual restore child is in the destructive phase or was interrupted. This is not host loss/power loss evidence.
- Item 80 calls `GET /api/health` and then inserts directly into a probe table; it does not execute the claimed authenticated business operation. Current main's script does perform authenticated customer/work-order creation and readback after restore.

**Feature classification:** branch-only optional resilience harness is `UNIQUE_PARTIAL` but materially weaker than current main's broader item-89 and post-restore acceptance. Do not transplant the shell script or workflow as-is. The only narrowly interesting part is the proposed extra interruption/concurrent-write coverage; it requires redesign, true bundle restore/readback, reliable child-process interruption synchronization, and explicit skipped-vs-passed assertion accounting.

The 503 health endpoint change remains a separate `UNIQUE_PARTIAL` candidate: its current test only searches source text and the optional shell drill expects non-200 during DB outage. Current main's Docker healthcheck expects HTTP 200 for a healthy app and current main script tests DB network failure separately. Before deciding semantics, define whether `/api/health` is liveness or readiness, then add real HTTP tests for healthy DB, DB-down, and DB-recovery behavior plus Compose healthcheck integration. Exact-head branch workflows were not returned, so neither branch-specific feature has acceptance evidence.


## Direct blob comparison against current main

All 7 merge-base changed paths have distinct branch blobs relative to main: workflow, server.js, new item-89 test, protected ledger JSON/Markdown, resilience note and self-hosted acceptance script. The ledger changes are unauthorized and must not be applied. The workflow/test/shell/code deltas are assessed individually in the second-pass section above; the two documentation files are historical. No exact-head workflow run exists for this head.


## Second-pass test semantics — 2026-12-14

Inspected exact branch source `backend/test/team2_item89_health_fail_closed.test.js` and `backend/src/server.js` at branch head `ab3903785a4c1dddf809ce2ec7f5d04bee2e00b7`. The test reads source files and asserts regex/text fragments for the health route, Docker HEALTHCHECK and readiness helper. It does not launch the HTTP server, inject a database ping failure, issue an HTTP request, or assert a socket-level 503/200 response. It is therefore a source-structure test, not a runtime route integration test. The 503 behavior remains a credible narrow candidate, but it is not runtime-verified here. Required before extraction: isolate DB probe injection, start the actual app, test healthy and failing DB states over HTTP, assert status/body/cache headers and container health behavior, then obtain independent review. No code was changed.
