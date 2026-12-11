# OpsCore evidence index

- Generated: 2026-12-11
- Main HEAD at refresh: `606a36443e66f4384397773106f3566c97d1d0db`
- Ledger: `docs/baseline/closure/UNIFIED_CLOSURE_LEDGER_242.json`
- Status: **NOT_CLOSED**
- Current ledger: 144 CLOSED · 31 PARTIAL · 0 OPEN · 67 BLOCKED.
- Scope: repository and CI evidence only; no production, buyer-host, physical-device, legal or
  independent-security certification is implied.

## Runtime evidence produced in this change

- Job https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/48781781664/job/149971791466 — run 48781781664, job 149971791466, commit `603d1e9d0e34c3c097f3f5f5d9b54a652be07fc2`, service container
  `postgis/postgis:18-3.7`. Closed items 222 and 226.
- Artifacts: `signed-tenant-postgres-18-ci-coverage-48781781664`, `opscore-dispatcher-map-authenticated-postgis-e2e`.
- Backend suite `node scripts/release-test-runner.js`: 1536 tests, 1505 passed, 5 failed, 26 skipped.
  Both failing files are sandbox-only: one needs `GITHUB_RUN_ID`/`GITHUB_RUN_ATTEMPT` and passes when set,
  the other shells out to `ruby`, which the sandbox lacks.

## Evidence still outstanding

67 items, grouped in `blockedDependencyRegister` inside the ledger. Each entry names the
dependency, the existing implementation in `main`, the owner and the next action.
