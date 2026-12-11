# Live PostgreSQL and Dispatcher Map evidence — 2026-12-10

**Tested source commit:** `64f0d58e0935968a362d03f6ad3438969048343e` (exact current `main` at verification)
**Workflow:** [Vercel deploy acceptance run 48648452757](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/48648452757), job `149516976435` (completed successfully).
**Evidence boundary:** disposable PostgreSQL 18 + PostGIS CI and authenticated browser/HTTP acceptance. This is engineering acceptance evidence, not production certification, buyer-host acceptance, or physical-device acceptance.

## Item 111 — coordinate privacy at the authorization boundary

- `backend/test/postgres-commercial-acceptance-http.test.js` exercised two independently authenticated tenants against PostgreSQL/PostGIS.
- The job recorded `signed-postgis-viewport-audit-and-private-cache=PASS`: both tenant responses had `Cache-Control: no-store, private, max-age=0`; one persisted `map_viewport_access` audit row per tenant; audit metadata contained no raw bounds or coordinates.
- The job recorded `signed-postgis-viewport-http-two-tenant-isolation=PASS`: each session received only its own spatial feature.
- Forged tenant-B `organizationId` while authenticated as tenant A returned HTTP 403 without disclosing tenant-B GIS data.
- Browser artifact `opscore-dispatcher-map-authenticated-postgis-e2e` (artifact ID `16458060948`) reported PASS across 320, 375, 430, 768, 1366 and 1920 px viewports; RTL desktop/mobile passed; browser page errors were zero; tenant A/B WebGL feature rendering remained isolated.
- `backend/test/section6_item111_map_privacy.test.js` verifies map audit metadata allowlisting, coordinate redaction from logs/production telemetry, and that runtime request metrics discard query strings. The query-string metrics redaction fix was merged in PR #844 before this tested main commit.
- Scope note: this closes the engineering privacy boundary at the tested CI/browser boundary. It does not assert production deployment or independently certify every downstream external telemetry processor.

## Item 116 — offline queue replay conflicts

- `backend/test/postgres-commercial-acceptance-http.test.js:569-625` ran authenticated `POST /api/v1/sync` against disposable PostgreSQL 18.
- First event was applied; exact replay returned `duplicate`; altered payload reusing the same client event ID returned `SYNC_IDEMPOTENCY_CONFLICT`.
- Tenant B attempting to replay tenant A's event returned isolated `NOT_FOUND`; conflict queues were verified tenant-scoped.
- Workflow job `149516976435` emitted `mobile-offline-sync-live-http-replay-conflict-two-tenant=PASS`.

## Item 117 — idempotency on resend

- Same live HTTP/PostgreSQL execution proved exact resend does not apply a second mutation and returns `duplicate`.
- Reuse of the same event ID with changed payload is rejected as `SYNC_IDEMPOTENCY_CONFLICT`; cross-tenant reuse cannot observe or mutate the original tenant's event.
- Workflow job `149516976435` emitted `mobile-offline-sync-live-http-replay-conflict-two-tenant=PASS`.

## Still partial

- Item 120 remains PARTIAL: server-side expired-session sync returns 401 and persists no event, but preservation and recovery of the encrypted offline queue on a physical mobile device after re-authentication is not yet evidenced.
- Item 124 remains PARTIAL: map responses are private/no-store and tenant sessions are isolated, but a dedicated shared intermediary/cache cross-tenant bleed test is still needed.
- Item 196 remains PARTIAL: CodeQL CI is green on this head, but authoritative alert disposition and independent DAST/SAST attestation remain outstanding.
- Items 231, 233, 234 and 241 require external independent security review, buyer-hosted install/upgrade/restore and business-flow acceptance, and buyer-held signing key plus signed delivery receipt respectively.

## Explicit limitations

The run's acceptance report states that Vercel preview deployment and mobile device builds are out of scope. The signed-tenant route-coverage artifact identifies its environment as CI and sets `productionCertification=false` and `productionPromotionPerformed=false`. No production sign-off is claimed.


## Follow-up evidence captured after the initial three promotions

### Item 120 — remains PARTIAL

- Vercel acceptance run 48648452757/job 149516976435 emitted `mobile-offline-sync-expired-session-denied=PASS`: expired session returned HTTP 401 and persisted no event.
- Section 7 mobile residual workflow 48651809577 artifact 16459146503: 33/33 Node tests passed, including durable 401/403 gates, same-identity reauthentication requirement, and queue-preservation contracts; PWA cache tests passed 4/4.
- No physical-device test proves encrypted queue contents survive process/device restart and replay after same-identity reauthentication. Remains PARTIAL.

### Item 124 — remains PARTIAL

- The same Section 7 artifact passed tests for distinct server/user/organization scopes, scoped queue/cache reads, mission-cache associated-data binding, and PWA exclusion of private APIs/map tile requests from service-worker caching.
- These are source/policy contracts, not a runtime two-account SQLCipher cache-switch or shared intermediary-cache bleed test. Remains PARTIAL.

### Item 196 — remains PARTIAL after PR #845

- PR #845 merged at `5ba1b11b83dae10d79fa8d83534c98160c8a9c29`; CodeQL run 48649683425 passed JS/TS, Python and Actions.
- JavaScript SARIF artifact 16457232909 contained two `js/insufficient-password-hash` results, both marked `inSource` suppressed and verified by the workflow's SARIF assertion.
- The SARIF upload step was skipped because repository variable `CODEQL_ADVANCED_SETUP` was not enabled. No GitHub alert disposition or independent DAST/SAST attestation is claimed.


## Scope correction — Dispatcher Map external tiles (2026-12-11)

The evidence above proves the authenticated API, tenant-scoped PostgreSQL/PostGIS responses, browser-rendered tenant feature isolation, and server-side log/telemetry redaction for the tested GeoMap/API path. It does **not** prove that every map surface is offline or that no geographic viewport leaves the deployment.

A separate source inspection found that `backend/web/dispatcher-map.html` defaults to the OpenFreeMap Liberty style and `backend/web/dispatcher-map.js` loads MapLibre GL JS from unpkg. Opening Dispatcher Map therefore makes external style/tile/glyph requests that reveal the viewed geographic area to the provider. This path was not part of run 48648452757/job 149516976435 or artifact 16458060948.

Accordingly, do not use this evidence as a global zero-outbound-coordinate claim. Closure items 109 and 111 are PARTIAL until Dispatcher Map is explicitly opt-in/self-hosted and a browser network-boundary test proves the default. Item 194 remains PARTIAL pending independent map/font/data legal review. See `docs/commercial/MAP_AND_FONT_LICENSE_INVENTORY.md` and the implementation-divergence note in ADR-006.
