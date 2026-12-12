# OpsCore evidence index

- Generated: 2026-12-11
- Main HEAD at refresh: `b594822352f3e7825727cfc9efa7a1b2fe891fdc`
- Ledger: `docs/baseline/closure/UNIFIED_CLOSURE_LEDGER_242.json`
- Status: **NOT_CLOSED**
- Current ledger: 150 CLOSED · 29 PARTIAL · 0 OPEN · 63 BLOCKED.
- Scope: repository and CI evidence only; no production, buyer-host, physical-device, legal or
  independent-security certification is implied.

## Runtime evidence produced in this change

- Job https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/48781781664/job/149971791466 — run 48781781664, job 149971791466, commit `b594822352f3e7825727cfc9efa7a1b2fe891fdc`, service container
  `postgis/postgis:18-3.7`. Closed items 222 and 226.
- Artifacts: `signed-tenant-postgres-18-ci-coverage-48781781664`, `opscore-dispatcher-map-authenticated-postgis-e2e`.
- Backend suite `node scripts/release-test-runner.js`: 1536 tests, 1505 passed, 5 failed, 26 skipped.
  Both failing files are sandbox-only: one needs `GITHUB_RUN_ID`/`GITHUB_RUN_ATTEMPT` and passes when set,
  the other shells out to `ruby`, which the sandbox lacks.

## Evidence still outstanding

67 items, grouped in `blockedDependencyRegister` inside the ledger. Each entry names the
dependency, the existing implementation in `main`, the owner and the next action.


<!-- unified 2026-12-12T06:22:26Z main=0a96bc6e649b092d01c9b1dbb6759503b7b6eee5 counts={'CLOSED': 165, 'PARTIAL': 19, 'OPEN': 0, 'BLOCKED': 58} -->
