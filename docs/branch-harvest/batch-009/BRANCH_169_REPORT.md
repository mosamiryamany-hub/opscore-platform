# Branch 169 — fix/b2-acceptance-versioning-and-licenses-redos-20261212

- **Live head:** `d9bc8a05edc4b272ce5fd074865a62649963632e` (inventory prefix matches)
- **Main:** `7124c7992e77a95e8ee3d20df51f1be61e7bd766`
- **Ahead/behind:** 2 / 64; **merge base:** `a79ece461d48fb8a826a882cc700975bc14d99a6`
- **Files (3):** `.github/workflows/opsc-b2-credentials-acceptance.yml`; `scripts/__tests__/license-file-pattern.test.mjs`; `scripts/generate-third-party-licenses.js`.

## Finding

The production license generator is unchanged in behavior at the compared tip (generator source blob identical to main). The test-only ReDoS regression test replaces a frozen copy of the prior regex matcher with an explicit filename-to-classification map for the test corpus. This changes the test oracle; it does not alter the production matcher or establish a runtime security fix.

## Exact CI failure investigation

The exact-head OpsCore CI run is **49013477221**. The top-level `verify` job completed successfully. The failing job was `digital-twin-postgres-18-postgis-acceptance / isolated-postgres-rls-and-http-acceptance`, specifically step `Run Team-1 PostgreSQL 18 acceptance regression tests`. Its failed subtest was:

```text
not ok 4 - item15: backend terminated mid-bind leaves no row and no tenant state
failureType: uncaughtException
error: Connection terminated unexpectedly
code: ERR_TEST_FAILURE
```

The same job's other tenant, migration atomicity, signed-context, route-coverage and database checks shown in its log include numerous PASS results; the isolated failure above nevertheless makes the OpsCore CI run red. CodeQL and Vercel succeeded, but they do not override the failed PostgreSQL acceptance job. The log does **not** establish that the license ReDoS test caused the failure.

**Classification:** `BRANCH_UNIQUE_NOT_ON_MAIN` (test-only corpus/oracle change) + `NEEDS_REVIEW`; CI failure retained as an unrelated observed acceptance failure unless further evidence links it.

**Local tests:** not run in this inspection. No production runtime feature is added. Do not describe this branch as a ReDoS production fix or as a passing CI branch.
