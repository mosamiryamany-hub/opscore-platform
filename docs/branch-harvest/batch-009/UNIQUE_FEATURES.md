# Batch 009 — Unique Features

## B9-F163 — Alertmanager delivery verifier hardening

**Branch:** `closure/team-4-final-20261212`  
**Head:** `a1420fd85e2038a286994065165758108c24bed4`

The branch version of `observability/scripts/verify-alert-delivery.js` is a distinct implementation from main (branch blob `eb3f35600ade030688355f65dac31345ae039338`; main blob `a2934cc6f685278b4315421aff937a8a6b447cbb`). It adds:
- configurable retry budget bounded to 1–5 attempts;
- AbortController timeout per request;
- bounded exponential/linear backoff;
- deterministic 4xx failures are not retried;
- explicit success semantics: Alertmanager accepted the alert, operator must still confirm real-channel receipt.

**Classification:** `BRANCH_UNIQUE_NOT_ON_MAIN`, with `NEEDS_RUNTIME_VALIDATION`.

The exact branch head contains four focused tests covering transient retry, exhausted retries, no retry for 4xx, and timeout. No GitHub Actions run was returned for the exact head, these tests were not independently rerun in this inspection, and no live channel delivery receipt was provided. This is a candidate for a future focused port/review, not an accepted or completed feature.

## Test-only unique artifact — B9-F169

Branch 169 adds `scripts/__tests__/license-file-pattern.test.mjs`, but does not change the production generator or matcher. Its test replaces a frozen regex oracle with an explicit expected-classification map. Exact OpsCore CI run 49013477221 failed in Team-1 PostgreSQL acceptance subtest item15 due to an uncaught `Connection terminated unexpectedly` (`ERR_TEST_FAILURE`), not an observed license matcher failure. Preserve as a test-only review lead, not as a production ReDoS fix or a green test artifact.
