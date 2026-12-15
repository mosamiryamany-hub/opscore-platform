# OpsCore Web Acceptance — Current-main Static Review

- Review date: 2026-12-16
- Repository: `mosamiryamany-hub/opscore-platform`
- Reviewed base: `main@b9cd2fc328fa3f7cba758f57c55ff1cdff62ce44`
- Related candidate: [PR #1087](https://github.com/mosamiryamany-hub/opscore-platform/pull/1087)
- Candidate head reviewed: `2f0ffb9a8774c865e955fee0fc313ce5a9ac9199`
- Result: `STATIC_REVIEW_COMPLETE_FOR_SCOPE / RUNTIME_ACCEPTANCE_NOT_RUN`
- Change policy: no main write, merge, production migration, deployment, branch deletion, or CI bypass.

## 1. Baseline and evidence freshness

The live GitHub main ref resolves to `b9cd2fc328fa3f7cba758f57c55ff1cdff62ce44`.

The existing acceptance documents do not share this baseline:
- `docs/baseline/closure/FEATURE_RECONCILIATION_MATRIX.json` declares baseline `db9733f2920045c506aede7aba14f0965c46ebba`.
- `docs/architecture/UNIFIED_PRODUCT_CAPABILITY_INVENTORY.md` declares snapshot baseline `2947c2fcefd222c966e23ebada4ba2846a713f0f`.
- `docs/release/UNIFIED_RELEASE_ACCEPTANCE_REPORT.md` declares `135c17b3f89dacc723c9db0a6880647e1dd86fd3` and includes older deployment/PR observations.
- `docs/baseline/closure/UNIFIED_CLOSURE_LEDGER_242.json` records counts 234 CLOSED / 0 PARTIAL / 0 OPEN / 8 BLOCKED, but its revalidation `currentMain` is `5b61bb29f8c55e7855110f4122c4d7388f756ab5`, not the live main SHA. Its top-level `main` field is a ledger pointer, not the current branch ref.

Therefore the 234/8 status is retained as the recorded ledger state, but it is not treated here as fresh feature-by-feature acceptance on `b9cd2fc`.

## 2. Directly reproduced current-main web discrepancies

### 2.1 Public pricing route and links remain on main

Verified on `main@b9cd2fc`:
- `backend/web/pricing.html` exists.
- `backend/web/index.html` contains one `/pricing.html` link.
- `backend/web/verify/release.html` contains three `pricing.html` references, including two links.
- The browser and accessibility audit page lists include `pricing.html`.

This conflicts with the stated commercial-surface direction in PR #1087: no public pricing page; buyer-specific commercial terms only by executed written agreement.

### 2.2 Locale package is internally consistent at 101, not the proposed 100

A direct static count on current main found:
- locale JSON files excluding manifest: 101
- server catalogue entries: 101
- loader supported codes: 101
- manifest localeCount and entries: 101
- duplicate catalogue codes: 0
- catalogue codes missing from loader or manifest: 0
- validator hard-codes 101 in both file-count and manifest-count checks.

The 101 set includes Bislama (`bi`). Thus the current main package is internally aligned at 101; it is not a broken 100-locale package. The policy decision to reduce it to 100 is represented by PR #1087, not yet present on main.

### 2.3 Browser/accessibility route coverage misses two important web surfaces

On main, both:
- `backend/scripts/ui-browser-audit.js`
- `backend/scripts/ui-accessibility-audit.js`

include `pricing.html` but omit `supply-chain.html` and `digital-twin-room.html`, despite both pages existing in the current web tree and being linked from the home page.

## 3. PR #1087 static review

PR #1087 is open, targets main, and its reviewed head is `2f0ffb9a8774c865e955fee0fc313ce5a9ac9199`. Its 16-file change set directly addresses the three discrepancies above:
- removes `backend/web/pricing.html` and removes pricing references from home and release proof;
- changes the catalogue, loader, manifest, locale files, validator and completion register from 101 to 100 by removing `bi`;
- updates browser/accessibility page coverage to include Supply Chain and Digital Twin instead of Pricing;
- adds/updates regression assertions for pricing removal and the 100-locale contract.

Independent static comparison of the PR branch confirmed:
- locale files/catalogue/loader/manifest all count 100;
- no duplicate catalogue codes;
- no catalogue code missing from loader or manifest;
- validator hard-codes 100 consistently;
- pricing page is absent and no pricing reference remains in home or release proof;
- browser/accessibility scripts include Supply Chain and Digital Twin.

This is static consistency evidence only. No CI job, browser automation, accessibility scan, or runtime test was executed by this review. PR #1087 must remain unmerged until its required protected checks pass.

## 4. Feature-anchor presence check

The existing feature reconciliation matrix contains 11 capability records. The declared implementation anchors were checked against the current main Git tree. All declared file anchors were present; the only apparent non-match was the directory anchor `backend/web/`, which exists as a directory (the check was file-path based). Presence does not establish behavior, route health, tenant isolation, or runtime acceptance.

The matrix is still an older snapshot and does not replace a current-main functional review.

## 5. Work still required before web acceptance

1. Run the current-main web test suite and targeted tests after the CI queue becomes usable.
2. Run browser and accessibility acceptance against the actual built web application, including home, portal, control plane/rooms, Contact Center, Supply Chain, Digital Twin, legal/policy pages, and release proof.
3. Verify authentication, session lifecycle, RBAC/tenant boundaries, core CRUD/workflows, evidence upload, notifications, maps, and API error paths using a controlled acceptance tenant.
4. Verify the current production deployment source SHA and bind runtime evidence to that exact deployment. Do not infer deployment acceptance from HTTP health alone.
5. Reconcile the feature register and ledger against `b9cd2fc` using item-specific evidence; do not change CLOSED/BLOCKED statuses merely because source files exist.
6. Keep Production Neon migrations blocked until the exact application database is proven; `neondb` must not be selected by default.

## 6. Explicit non-claims

- No browser, Playwright, axe, API, end-to-end, or production functional acceptance was run in this static review.
- No feature was promoted to CLOSED by this report.
- No migration, deployment, merge, release tag, or production mutation occurred.
- PR #1087 is not approved or merged by this report.


## 7. Second-pass audit coverage finding (2026-12-16)

A complete enumeration of `backend/web/**/*.html` on current main found 23 HTML pages. The current-main browser and accessibility audit scripts each enumerate only 15 pages; eight are omitted:
- `control-room.html`
- `decision-simulation-room.html`
- `digital-twin-room.html`
- `dispatcher-map.html`
- `executive-command-room.html`
- `offline.html`
- `supply-chain.html`
- `workflow-command-room.html`

PR #1087 adds Supply Chain and Digital Twin and removes Pricing, so its browser/accessibility lists cover 16 of 22 remaining HTML pages. Six remain omitted from both audits:
- `control-room.html`
- `decision-simulation-room.html`
- `dispatcher-map.html`
- `executive-command-room.html`
- `offline.html`
- `workflow-command-room.html`

This means the PR improves coverage but does not make the browser/accessibility inventory exhaustive. Before web acceptance, classify each of the six omitted pages as either (a) a supported user-facing surface that must be scanned, or (b) intentionally excluded with a documented reason. Do not silently count them as covered.

## 8. Runtime audit execution prerequisites

The audit scripts launch Playwright Chromium and inject axe-core, using `OPSC_UI_BASE_URL` (default `http://127.0.0.1:4173`). The backend package manifest does not declare Playwright or axe-core, but both UI workflows explicitly install pinned versions (`playwright@1.65.1`, `axe-core@4.14.1`) and install Chromium. Dependency provisioning is therefore present in those workflows; the absence from the application manifest is not, by itself, a CI defect.

No browser process was launched during this static review. These are source-level coverage observations, not runtime test results.


## 9. Important boundary of the current browser/accessibility workflow

The UI workflow starts `python3 -m http.server 4173 --directory backend/web` and runs the browser audit against that static file server. It does not start `backend/src/server.js`, connect an acceptance database, seed a tenant, or authenticate a session. The audit script checks page HTTP status, a single main landmark and skip link, keyboard focus on the skip link, horizontal overflow at three viewports, one RTL layout case, page JavaScript errors, and axe violations.

Therefore, even a green browser/accessibility workflow is evidence for static-page rendering, responsive layout, keyboard skip-link behavior, and the scanned accessibility rules only. It does not prove login, API-backed workflows, permissions, tenant isolation, marketplace ordering, contact-center calls, GIS operations, Digital Twin persistence, or database writes. Those require a separate authenticated end-to-end acceptance environment.

## 10. Six remaining page-coverage exclusions on PR #1087

The PR version of both audit scripts scans 16 of its 22 HTML pages. The following six remain omitted and need an explicit decision:
- `control-room.html`
- `decision-simulation-room.html`
- `dispatcher-map.html`
- `executive-command-room.html`
- `offline.html`
- `workflow-command-room.html`

The pages are present in the PR tree; no conclusion is made here that all six are production routes. The acceptance owner must either add supported surfaces to the scan or document why each is excluded.


## 11. Existing API/functional test assets found (not executed in this review)

The current main tree includes meaningful automated test assets, so the remaining task is to obtain and inspect their results rather than invent a new feature inventory:
- `backend/test/portal-http.test.js`: starts the real Node server with an isolated SQLite database and exercises bootstrap, login, customer creation, one-time portal invitation exchange, HttpOnly portal cookie, overview access, and token replay/unauthenticated denial.
- `backend/test/supply-chain-http.test.js`: starts the real server with isolated SQLite and exercises warehouse, supplier, item, stock adjustment/transfer, portal invitation, catalog and order/shipment lifecycle.
- `backend/test/digital-twin-room-contract.test.js`: checks browser-to-server route wiring and auth/scope/anti-mock source contracts; it is not a live Digital Twin API/database acceptance.
- `backend/test/contact-center-workbench.test.js`: checks Contact Center DOM selectors, consent/configuration gates, and room/API wiring; it is not a real voice-provider or telephony call.
- `backend/test/admin-route-rbac-matrix.test.js`: is skipped unless `OPSC_ADMIN_ROUTE_MATRIX_ISOLATED=1`; the current `opscore-ci.yml` explicitly sets this variable and runs this matrix as a separate job step.

The release test runner enumerates `backend/test/*.test.js`; the CI workflow invokes it. These test assets are useful evidence sources, but their existence or inclusion in a queued workflow is not a passing result. Their actual TAP/JUnit outputs must be inspected after the queued run executes. SQLite HTTP acceptance also does not replace the separate live PostgreSQL/PostGIS/RLS acceptance.
