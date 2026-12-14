# Branch 251 — test/dispatcher-map-tenant-b-readiness-diagnostics-20261213

- Batch: 013 · Main baseline: `7124c7992e77a95e8ee3d20df51f1be61e7bd766`
- Head: `d495d96fed93fb6f21464d3e095a878b3122af7e` · Ahead/behind: **1 / 38** · 1 changed test file.
- Classification refined after direct test-source comparison: **UNIQUE_PARTIAL (BROWSER FAILURE DIAGNOSTICS) / MAIN_STRONGER OVERALL**.
- The branch adds tenant-B browser diagnostics to `backend/test/postgres-commercial-acceptance-http.test.js`: captures tenant-B console errors and failed requests; waits for map readiness; on readiness timeout writes `tenant-b-map-readiness-diagnostics.json` and `tenant-b-map-readiness-timeout.png`; on render timeout writes diagnostics and screenshot.
- Current main contains the broader authenticated tenant-A/tenant-B browser E2E path, but its current test does not retain all of the branch's tenant-B console/request-failure collections and readiness-timeout diagnostic artifact behavior.
- Main is stronger overall: it includes a forged tenant-B organizationId request while authenticated as tenant A and verifies no tenant-B GIS data disclosure; it also uses a more robust lavender pixel color-ratio detector instead of the branch's fixed RGB threshold. The branch must not replace main's test file.
- No tenant-B browser runtime evidence or actual screenshots from this branch head were independently verified; the code only defines diagnostics to be emitted when the opt-in browser E2E runs and fails.
- Action: preserve as a **selective diagnostic instrumentation candidate** only. If useful, extract the pageB console/request/readiness failure diagnostics as a narrow additive test improvement after a separate browser E2E run; do not port the file wholesale. No product capability or tenant isolation proof is newly established by this branch.
- Dependencies: authenticated dispatcher map, disposable tenant-A/B fixtures, PostgreSQL acceptance database, Playwright/MapLibre browser environment and opt-in external assets.
- No main, PR, deployment or closure ledger changes were made by this harvest.
