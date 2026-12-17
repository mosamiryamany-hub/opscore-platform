# Executive Task M-01 — Mobile parity implementation record

**Status:** OPEN — first implementation increment only; not a parity certificate.  
**Repository:** `mosamiryamany-hub/opscore-platform`  
**PR:** #1115  
**Implementation branch:** `feat/mobile-full-web-parity-20261217-r2`  
**Initial main base:** `23a9d6ee54e66ff3c7e7fe67bd869ddb8e459886`  
**Evidence rule:** use the latest head SHA and checks displayed on PR #1115; historical implementation commits are not acceptance evidence.

## Implemented in this increment

### Identity and customer session boundary
- Employee authentication continues to use the existing mobile auth/session lifecycle.
- Customer portal has a separate sign-in entry and a separate portal cookie session.
- Portal exchange never returns the scoped bearer in JSON, even when a caller supplies the former native-client header.
- Native portal requests use `credentials: include`, remove employee Authorization, and do not trigger employee-session expiry handling on portal 401 responses.
- Portal logout expires the portal HttpOnly cookie.
- The app does not persist the portal credential in JavaScript SecureStore.

### Commerce Store
- Customer-scoped published catalogue and search through `GET /api/v1/portal/catalog`.
- Cart quantity controls and order submission through `POST /api/v1/portal/orders`.
- Customer order history through `GET /api/v1/portal/orders`.
- No payment-provider transaction is claimed; checkout is only as complete as the server order contract and provider configuration.

### Warehouse Intelligence
- Reads: warehouses, bins, items, stock balances, reservations, inventory ledger, suppliers and purchase orders.
- Writes: stock adjustment, stock transfer, purchase-order approval and goods receipt.
- Mutations use idempotency keys and the server-side tenant/sector/site authorization boundary.
- Adjustment and transfer expose optional bin, lot and serial identifiers. Goods receipt accepts PO-line quantities and optional bin/lot/serial metadata.
- The UI does not create mock stock or infer missing inventory records.

### Customer Portal
- Customer identity is separate from employee identity.
- Customer overview, work orders, appointments, order history and appointment rescheduling are displayed through portal-scoped endpoints.
- Customer service cases, conversations, document/invoice access, return initiation and full support lifecycle are not yet implemented in this mobile increment.

### Other enterprise surfaces added in this increment
- **Contact Center:** tenant-scoped queue/status, claim, conversation transcript, assignment-gated human reply and resolution. Reply/resolve controls are enabled only when the server-assigned operator matches the current user's ID.
- **Control Plane:** tenant-scoped snapshot, runtime/anomaly/feature-flag summaries and owner/admin-only Safe Mode changes with a required reason. Recovery bundle export is intentionally not exposed in this mobile slice.
- **Operations / workflows / finance:** read-only views over existing daily brief, operations cockpit, workflow catalogue, decision engine, control tower, value intelligence, financial settings, estimates and observability performance APIs.
- **Digital Twin:** persisted snapshot listing, integrity read and explicit user-triggered snapshot creation. The UI does not label a snapshot valid unless the API returns a positive integrity result.
- **AI / Autopilot:** governed copilot instruction can create a pending proposal; proposal listing, approval and rejection are available. The mobile client does not expose an automatic execution action.

### Contact Center supervisor increment (follow-up)
- Added native supervisor agent roster and supervisor audit activity using the existing role-gated APIs.
- Added tenant-scoped CRM customer search, conversation customer profile read and customer-link workflow.
- Added supervisor handoff reassignment with server-validated target membership and mandatory reason; ordinary agents remain limited to their own assigned replies and resolutions.
- Added source-contract coverage for these routes and UI entry points. These additions do not certify the complete omnichannel customer-chat or telephony lifecycle.

## Web-to-mobile parity matrix

The initial route/page matrix is recorded in `mobile/docs/WEB_MOBILE_PARITY_MATRIX_M01.md`. It is intentionally marked INCOMPLETE: current page routes are mapped to the new and pre-existing native surfaces, but all controls, page variants, provider round trips and both-platform workflow evidence have not yet been accepted.

## Tests added
- `mobile/scripts/native-commerce-portal-api.test.mjs`: cookie-only portal exchange, session separation, route and idempotency contract assertions.
- `mobile/scripts/enterprise-workspace.test.mjs`: Store/WMS/Portal workspace, Contact Center supervisor/CRM, retry-idempotency and API contract assertions.
- `backend/test/portal-http.test.js`: real HTTP exchange, caller-controlled-header non-disclosure, cookie access and logout invalidation.
- Both mobile test files are included in `npm run verify`.

## Explicitly open acceptance gates

1. Required CI on the final PR head, including backend tests, mobile verify, CodeQL, Android preview and iOS archive.
2. Actual Android and iOS device tests for HttpOnly cookie persistence, customer sign-in, checkout, logout and app restart.
3. WMS real-world workflow acceptance for receiving, transfers, adjustments, counts, barcode/QR scanning, lot/serial controls, offline behavior and ledger reconciliation.
4. Payment sandbox/provider round-trip, failure, webhook replay, refund and order cancellation acceptance.
5. Customer service cases, appointments, shipment tracking, returns, omnichannel provider delivery, full supervisor analytics, customer documents/invoices and the complete support lifecycle.
6. Page-by-page web-to-Android-to-iOS parity matrix for every current web page and every visible operational control.
7. Remaining enterprise surfaces: full page-level command/control parity, GIS/dispatcher controls, Digital Twin scenario modelling, reports/finance write paths, workflow authoring/approvals, AI tool/agent governance, governance/admin, integrations and observability actions.
8. Adversarial tenant/sector/site and role tests on the final mobile workflows, plus PostgreSQL end-to-end evidence.
9. Owner-signed Android commercial artifact and iOS signing/App Store archive; no owner signing credentials were used.
10. Production deployment and production database/provider changes remain outside this task without explicit owner approval.

## Latest implementation checkpoint — 2026-12-17

- PR #1115 was synchronized with the then-current `main` (`be70f481923debd804022ebb3cc3397810327cc7`) using a two-parent merge commit; the PR comparison subsequently reported **0 commits behind**.
- Follow-up native Contact Center work added supervisor agent/activity views, CRM search/profile/link and authorized handoff reassignment.
- Contact Center supervisor source-contract tests were added, and the parity matrix was updated to keep the surface PARTIAL rather than overstating omnichannel parity.
- The latest mobile regression test also inspects the server routes to ensure the retryable AI, Safe Mode and Contact Center actions actually consume the idempotency key (client headers alone are insufficient).
- Latest checked CI snapshot before this checkpoint: PR #1115 run `50042669880`; OpsCore CI `50042682738`; Android preview `50042682663`; iOS archive `50042683333`; CodeQL `50042683471`; PostgreSQL GIS/Contact Center `50042683490`. These were QUEUED/PENDING, not passing. Recheck the live PR head for final status.
- No production deployment or production data mutation was performed. Android/iOS artifacts and physical-device acceptance remain unproven until the corresponding jobs and device evidence complete.

## Acceptance rule

A route client, screen, green build or source-level assertion is not functional parity. Each capability is certified only with positive and negative workflow evidence on the exact release SHA and platform. Device-only and external-provider requirements remain separately classified; this document does not close them.


## Web route inventory correction — 2026-12-17

- Re-read the live `backend/web` directory on `main` and found 21 HTML entry pages.
- The initial parity matrix omitted five explicit routes: `control-room.html`, `executive-command-room.html`, `workflow-command-room.html`, `decision-simulation-room.html` and `offline.html`.
- Added these routes to the matrix with honest OPEN/PARTIAL states and concrete acceptance requirements. The existing Command Dashboard, workflow catalogue and Sync Center are treated as related surfaces, not proof of full page parity.
- This is a documentation-scope correction only; it does not close any mobile capability or establish Android/iOS device acceptance.


## Native workflow and decision simulation slice — 2026-12-17

- Added a dedicated Workflow & Decision Studio tab to the shared Expo application (Android/iOS): tenant-scoped workflow registry, version history and non-mutating work-order transition preview.
- Added a rollback-only operational scenario client. Every simulation request explicitly sends `rollback: true`; unavailable/disabled runtime is surfaced as unavailable with no synthetic result.
- Added API client methods and updated web/mobile parity states to PARTIAL, not certified. Workflow authoring/execution and full scenario evidence remain open.
- No production deployment, production database mutation, workflow execution or physical-device acceptance was performed.


## WMS work-order materials lifecycle — 2026-12-17

- Added mobile reads for reserved work-order parts and consume/release/return actions using the existing server routes `GET /api/v1/work-orders/{id}/parts`, `POST /api/v1/work-order-parts/{id}/consume|release|return`.
- Each write sends an Idempotency-Key; release and return require an operator reason. Server-side write scope remains authoritative.
- Verified route handlers in backend/src/server.js and API inventory; no new backend route or production data operation was added.
- Warehouse parity remains PARTIAL: cycle count and native camera barcode acceptance are still outstanding; device permission evidence not claimed.


## Native WMS barcode scanning — 2026-12-17

- Added Expo Camera barcode scanning to the Warehouse stock-adjustment surface using the existing expo-camera dependency.
- Supported QR/EAN/UPC/Code128/Code39 formats. A scanned value only selects an item when it exactly matches an item ID/SKU/barcode/GTIN/EAN/UPC in the already-authorized item master; unknown values fail closed and do not submit a stock operation.
- Camera permission is requested at runtime and scanner can be cancelled. Physical Android/iOS camera and permission acceptance remains DEVICE_REQUIRED until tested on real devices.
- WMS cycle count remains open; no claim of full warehouse parity.

## 17 December 2026 — current-main revalidation appendix

**Measured main:** `c9cbbeb71e4ae9577543a410a6dcf57223b9b32e`.

- PR #1115 is merged at `c98d5fa9e3b21f535da28d430d5963731d99f733`; this is the first native increment across Commerce, WMS, Customer Portal, Contact Center, Control Plane, Workflow, Digital Twin and AI, not complete parity.
- Main-head OpsCore CI passed PostgreSQL 18 signed-tenant/RLS checks, authenticated Dispatcher Map browser acceptance, PostGIS/Digital Twin checks and disposable 68-route acceptance. This is not Production 68/68 certification.
- CodeQL, Security/Observability and DR operational acceptance passed; Backblaze B2 upload/readback/restore was skipped.
- Android candidate validation uses an ephemeral test certificate; commercial-release was skipped. Main-head iOS archive run #50103797786 ended cancelled. No owner-signed APK/AAB/IPA, store submission or physical-device acceptance is claimed.
- PR #1122 is a documentation/evidence reconciliation only. Its proposed ledger counts are 233 CLOSED / 1 PARTIAL / 0 OPEN / 8 BLOCKED: item 38 is CLOSED for verified Production migration parity; item 41 remains PARTIAL pending representative Production workload/query-plan acceptance. Counts remain proposed until the PR merges.

**Current verdict: OPEN — NOT CLOSED.** Remaining device, signing, store, full parity and live-provider evidence stays open until independently verifiable evidence is attached.
