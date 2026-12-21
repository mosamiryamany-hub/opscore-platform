# Team 03 — Web ⇄ Mobile feature parity matrix (Android / iOS)

**Date:** 2026-12-21 (source refresh; device evidence remains outstanding)
**Main SHA measured for this matrix:** `c3363c3b0da2332805bac1217c095dd7785bdf65`
**Current implementation branch SHA:** `ed15c08a1688363dd03674492794e0b7d6656dea`
**Status of this document:** WORKING MATRIX — NOT A CLOSURE CERTIFICATE
**Rule applied:** a row is CLOSED only with device-level evidence on the approved release SHA.
Source-level presence, a shared API client, or a CI build is never recorded as parity.

## 0. Baseline measurements taken on 2026-12-18

| Measurement | Result |
|---|---|
| `main` HEAD (gh api + `git ls-remote`) | `1dbfc51e7d29fe8fa39234b999999197894c8ed9` (both agree) |
| Head commit | `chore(closure): rebind unified ledger to main baseline`, 2026-12-18T07:15:47Z |
| Android release workflow, run `50246666287` | `candidate-validation` = **success**; `commercial-release` = **skipped** (runs only on tag `opscore-mobile-v*`) |
| iOS archive validation workflow, run `50246666294` | **success** (unsigned device archive, macos-26, Xcode 26.4.1) |
| Mobile native parity slice merged | PR #1115 → `c98d5fa9e3b21f535da28d430d5963731d99f733` |
| Web HTML surfaces on main | 21 top-level `backend/web/*.html` pages + the `verify/*` pages listed by the M-01 matrix |
| Local `cd mobile && npm run verify` | **107 tests, 107 pass, 0 fail** after installing `ruby` 3.2.3 locally (first run had 1 env-only failure, see defects D-01) |

## 1. Page-by-page parity (every web surface, no exclusions)

| # | Web page | Android surface | iOS surface | Status | Remaining acceptance |
|---|---|---|---|---|---|
| 1 | `index.html` | Command dashboard + enterprise navigation | same shared RN source | PARTIAL | Home IA, every web surface link, role-dependent content tested on device |
| 2 | `control-plane.html` | Control-plane snapshot, anomaly/flag view, Safe Mode gate | same | PARTIAL | Full control panels, admin actions, audit on device |
| 3 | `control-rooms.html` | Ten independent authenticated Control Rooms | same | PARTIAL | Verify all ten web room cards, contact handoff queue, Digital Twin snapshot/integrity, role boundaries and device behavior |
| 4 | `control-room.html` | Dedicated Operational Workspace: eight authenticated operational rooms, search/status filters, priority triage, KPI counts, read-only record inspection | same shared RN source | PARTIAL | Verify exact room-to-web control mapping, role/tenant boundaries, API payload shapes and physical-device behavior; audit timeline now reads the confirmed tenant-scoped `GET /api/v1/audit?resourceId=` route also used by `backend/web/control-room.js`; tenant and role acceptance remains required |
| 5 | `executive-command-room.html` | Executive Command source workspace | same | PARTIAL | Executive KPIs, portfolio drill-down, approvals, escalation, sector scope; device equivalence |
| 6 | `workflow-command-room.html` | Workflow registry, version history, no-write transition preview | same | PARTIAL | Authoring/version management, role-denial tests, device acceptance |
| 7 | `decision-simulation-room.html` | Rollback-only scenario selector + result digest | same | PARTIAL | Server enablement, per-scenario PostgreSQL proof, before/after evidence |
| 8 | `offline.html` | Sync Center related, not page parity | same | PARTIAL | Offline policy, conflict resolution, retry/dead-letter, recovery control-by-control |
| 9 | `digital-twin-room.html` | Digital Twin snapshots + integrity | same | PARTIAL | Data freshness, scenario modelling, compare/replay, geospatial layers |
| 10 | `contact-center.html` | Separate native Customer Chat workspace | same | PARTIAL | Physical-device chat lifecycle, provider response quality/state, accessibility and failure-path acceptance |
| 11 | `contact-center-room.html` | Handoff queue, claim, transcript, reply/resolve, supervisor roster, CRM link, reassign | same | PARTIAL | Audit drill-down, consent/language, AI lifecycle, provider state, failure paths |
| 12 | `supply-chain.html` | WMS stock/warehouse/PO screens; native stock adjustment, transfer, PO approval, goods receipt, cycle counts, reservation-based order picking and exact-line package completion | same | PARTIAL | Returns, multiple-package UX, receiving edge cases, offline + physical-device barcode and pick/pack acceptance |
| 13 | `store.html` | Customer-scoped catalogue, cart, order submission (PR #1115: separate customer HttpOnly cookie session) | same | PARTIAL | Categories/promotions, payment, cancel/refund, shipment events, webhooks |
| 14 | `portal.html` | Customer sign-in, overview, work orders, appointments, order history, reschedule, order detail with issued invoice/notifications, governed cancellation request | same | PARTIAL | Cases, conversations, evidence, documents/downloads, returns, notification preferences, native payment-sheet acceptance |
| 15 | `customer-admin.html` | Customer Access Administration workspace | same | PARTIAL | Physical-device flow, invite lifecycle/audit and role-boundary acceptance |
| 16 | `dispatcher-map.html` | MapLibre native map (related surface) | same | PARTIAL | Dispatcher layers, assignments, geofences, route contracts, offline maps |
| 17 | `verify/release.html` | Native Release & Trust read-only proof view | same | PARTIAL | Signed release identity, SBOM/provenance, evidence navigation and device acceptance |
| 18 | `verify/database.html` | Native database-security verification view | same | PARTIAL | Evidence drill-down, strict admin scope and device acceptance |
| 19 | `verify/deployment.html` | Native deployment identity verification view | same | PARTIAL | Deployment/source SHA/health evidence drill-down and device acceptance |
| 20 | `pricing.html` | — none | — | **OPEN** | Plans, currency/tax disclosure, subscriptions, provider acceptance |
| 21 | `security.html`, `privacy.html`, `refund.html`, `legal.html`, `terms.html` | — no legal/help parity | — | **OPEN** | Approved content, versioning, locale review, consent, links |

Counts at the current source refresh: **OPEN = 2 rows** (20, 21; row 21 covers five pages), **PARTIAL = 19 rows**, **CLOSED = 0**. Row 4 moved from OPEN to PARTIAL after a dedicated native workspace was added; this is a source-level change only. Customer Chat has source implementation on the current PR branch but remains PARTIAL until device/provider acceptance.
Zero rows are CLOSED because no physical-device run has been executed on any release SHA (see `TEAM03_DEVICE_TEST_MATRIX_2026-12-18.md`). The four newly mapped surfaces are source-level increments only; they remain PARTIAL until role-boundary, runtime and physical-device evidence is recorded.

## 2. Module-by-module parity (mandate item 7)

| Module | Web | Android | iOS | Status | Remaining acceptance |
|---|---|---|---|---|---|
| Commerce | `store.html`, `portal.html` | catalogue, cart, order submit | shared source | PARTIAL | payment/refund flows, shipment events, device run |
| WMS | `supply-chain.html` | stock/warehouse/PO + adjustments/transfer/receipt | shared source | PARTIAL | picks, returns, counts, barcode scanning on device |
| Customer Portal | `portal.html` | sign-in, work orders, appointments, orders | shared source | PARTIAL | conversations, invoices, returns, evidence upload on device |
| GIS / Digital Twin | `dispatcher-map.html`, `digital-twin-room.html` | MapLibre screen, twin snapshots | shared source | PARTIAL | live freshness, layers, compare/replay; location permission on device |
| Contact Center | `contact-center.html`, `contact-center-room.html` | handoff queue + supervisor tools | shared source | PARTIAL | customer chat lifecycle, provider state |
| Workflow Studio | `workflow-command-room.html` | registry + version history (read-only) | shared source | PARTIAL | authoring, execution, role-denial |
| AI / Autopilot | AI surfaces | Governed AI Operations proposal workspace | same shared React Native source | PARTIAL | Offline/degraded behavior, device acceptance, proposal authorization and guarded execution evidence |
| Multi-Tenant / Multi-Site | tenant scoping on web | scope isolation unit tests on main | shared | PARTIAL | two devices + two tenants observed end-to-end (ledger item 118) |

## 3. What this matrix does NOT claim

- It does not claim functional equivalence. Every row above is PARTIAL or OPEN by construction.
- It does not claim that a shared React Native source implies parity between Android and iOS behaviour; each platform needs its own run.
- It does not claim any store, signing or device result. Those live in `TEAM03_SIGNING_AND_BUILD_EVIDENCE_2026-12-18.md`.


## Native Executive Command increment — 18 December 2026

- Added an Android/iOS shared React Native **Executive Command** workspace in `mobile/src/components/EnterpriseWorkspace.js`.
- Added an authenticated, independent source reader in `mobile/src/api.js` for the same 12 source endpoints used by `backend/web/executive-command-room.js`: dispatch, Contact Center, Digital Twin, financial portfolio, security, workflow registry, evidence, evidence integrity, safety contract, guardrails, organization governance and domain isolation.
- Each source fails independently. HTTP 401 and 403 remain explicit; unavailable sources are not replaced with sample values. Record counts are displayed only when the response contains an explicit array; governance/twin objects do not receive invented counts.
- Added a regression contract to `mobile/scripts/enterprise-workspace.test.mjs` covering the workspace, all 12 endpoint paths and no-fallback behavior.
- **Status: PARTIAL / SOURCE IMPLEMENTED — NOT CERTIFIED.** The PR-head CI verification is pending. No Android/iOS runtime, physical-device, accessibility, tenant-substitution or production endpoint acceptance is claimed. The implementation is read-only and introduces no backend/API/SQL changes.


## Native Customer Access and Release & Trust increments — 18 December 2026

### Customer Access Administration — PARTIAL / SOURCE IMPLEMENTED

- Added a native customer directory and one-time invitation flow to the shared Android/iOS workspace.
- Uses existing `GET /api/v1/customers` and `POST /api/v1/portal/access`; the latter is server-gated by `requireScope(c, 'admin')`.
- UI independently requires owner/admin role, supports the existing web validity windows (24h, 72h, 7d, 30d), and shares the one-time link via the operating-system share sheet.
- Invitation token remains transient in screen state and is not persisted. The current web counterpart does not expose a revoke workflow; none is invented here.
- Added source-contract regression assertions. No customer invitation was issued during this implementation.

### Release & Trust Verification — PARTIAL / SOURCE IMPLEMENTED

- Added native read-only proof surfaces for the three web verification pages: release, deployment identity and database security; also includes runtime health.
- Uses existing `GET /api/verify/release`, `GET /api/verify/deployment`, `GET /api/verify/database-security` and `GET /api/health`.
- Each endpoint is reported independently; 401/403/unavailable remain explicit. A successful HTTP response is not rendered as a release certification, and an `UNVERIFIED` payload remains unverified.
- Added source-contract regression assertions. No deployment, database, release or security setting was changed.

**Combined status:** PARTIAL / SOURCE IMPLEMENTED — CI is queued for the latest head. No device runtime, signed artifact, store, accessibility or physical-device acceptance is claimed.

## Native Customer Chat increment — 21 December 2026

**Source baseline:** `main` `c3363c3b0da2332805bac1217c095dd7785bdf65`  
**Implementation PR:** #1194, branch `mobile/unified-ios-android-release-main-c3363c3`  
**Latest branch head at documentation update:** `6a144226046a8968d4521f4c1658c0dd8a17203d`

- Added a separate native **Customer Chat** workspace; it is not merged into the employee Contact Center queue, Store or Customer Portal.
- Uses the existing server-owned Contact Center status and language registry, conversation creation, message send and human-handoff APIs.
- Requires explicit consent before creating a conversation and requires the server to confirm enabled, encrypted and text-assistant-ready service configuration.
- Uses idempotency keys for conversation creation, message submission and handoff requests.
- Displays the actual server transcript; it does not invent assistant replies or customer records.
- A handoff request is explicitly labelled as a queue request, never as proof that a human agent is connected.
- Corrected language registry parsing to consume the API's `languages` collection and omit duplicate language aliases.
- Raised the shared native row touch geometry to a 48-point minimum to satisfy the source-declared accessibility gate.

**Acceptance:** Team 3 native source acceptance run `50766877552` reports the native permissions/accessibility/offline source job **success** on implementation commit `3187c80b3828d1baaf46211d51144123c560cbe2`. Section 7 contract run `50766877778` is also tracked separately. The complete mobile source suite and standalone APK build remain in progress at this writing.

**Truth boundary:** Customer Chat is **PARTIAL / SOURCE IMPLEMENTED**, not device-certified. No physical Android/iPhone chat session, screen-reader session, live provider-quality test, signed commercial package or store acceptance is claimed by this increment.


## Native Control Rooms and AI / Autopilot source refresh — 21 December 2026

**Implementation PR:** #1194 — branch `mobile/unified-ios-android-release-main-c3363c3`  
**Current reviewed branch head:** `dba000b45c6bea0e2fe514ae066fb86f49c3a7fb`  
**Base main:** `c3363c3b0da2332805bac1217c095dd7785bdf65`

- Added a native Control Rooms tab with ten independently selectable authenticated room views. The API client enforces an fixed allowlist of eight existing routes plus two readers reusing existing Contact Center and Digital Twin API methods; unsupported room identifiers fail closed. The native room selector now maps all ten cards on the web Control Rooms page; physical-device and role-boundary acceptance remain open.
- Added/confirmed a dedicated Governed AI Operations workspace. It reads pending proposals, submits a prompt to the existing AI agent endpoint, and requires a separate human approval/rejection action. The UI explicitly states that approval alone does not execute a proposed mutation.
- Contract coverage was added for the eight room routes. Latest PR-head source acceptance, Section 7 contract tests, reproducible JS bundles, CodeQL and keyless PR signature acceptance are successful.
- **Status: PARTIAL / SOURCE IMPLEMENTED — NOT CERTIFIED.** No physical Android/iPhone run, provider acceptance, end-to-end two-tenant device proof, signed commercial package or store acceptance is claimed.

**Build truth at this refresh:** Android standalone preview APK build and unsigned iOS archive are still running; no artifacts are published yet. Android commercial release and iOS signed IPA jobs are skipped in the current PR workflow. These are release blockers, not passes.


### Native warehouse order fulfillment increment — 21 December 2026

- Added a distinct `Order fulfillment` workspace inside Warehouse Intelligence; the Store and Customer Portal workspaces remain independent.
- The workspace reads only authenticated `/api/v1/marketplace/orders` and `/api/v1/marketplace/orders/:id` responses. It records picks against active server-issued reservations using the existing idempotent `/picks` route, then calls server validation for picking completion.
- Added a one-package packing flow that maps every physical order line to its exact ordered quantity and submits the package to the existing `/packing/complete` endpoint. The server remains authoritative for reservation limits, pick completeness, package quantities, tenant scope and write authorization.
- Added contract tests for the API routes, backend handlers, reservation-overpick rejection and exact package-line mapping.
- **Status: PARTIAL / SOURCE IMPLEMENTED — NOT DEVICE-CERTIFIED.** No physical Android/iPhone fulfillment session, live warehouse transaction or release artifact is claimed by this source increment. Returns and multi-package editing remain open.


### Customer portal order lifecycle increment — 21 December 2026

- Added customer-scoped order detail rendering for order lines, issued invoice totals/lines, and server-returned order notifications using the existing HttpOnly portal session.
- Added an idempotent customer cancellation-request action. The app explicitly tells the customer that the request does not cancel the order immediately; the backend enforces eligibility, prevents duplicate open requests, blocks cancellation after picking, and requires refund reconciliation when payment has been received.
- **Status: PARTIAL / SOURCE IMPLEMENTED — NOT DEVICE-CERTIFIED.** No live payment-sheet, refund, document download, or physical-device acceptance is claimed.


## Native Operational Workspace and Android artifact identity hardening — 21 December 2026

**Implementation PR:** #1194 — branch `mobile/unified-ios-android-release-main-c3363c3`  
**Current branch head at last source update:** `1c9451eea769567c023ab7b6c6ff936b53587188`  
**Base main:** `c3363c3b0da2332805bac1217c095dd7785bdf65`

- Added a dedicated native Operational Workspace corresponding to `control-room.html`, with eight independently selected existing API-backed rooms, search, status filters, priority sorting, and explicit counts derived only from returned records.
- Record inspection is read-only. The audit timeline uses the confirmed `GET /api/v1/audit?resourceId=` endpoint already used by `backend/web/control-room.js`; the server handler passes the authenticated tenant context into `store.auditLog`.
- Hardened the standalone Android APK verifier to read package name, version name and version code from the built APK manifest using Android `aapt`, and compare those values with the expected app configuration. Mismatched or stale package identity fails closed.
- Added verifier tests for correct identity, wrong package and wrong version code.
- Latest PR-head CI is queued/running at this matrix update. No claim is made that the new verifier or audit timeline has passed CI/device acceptance yet.
- **Status: PARTIAL / SOURCE IMPLEMENTED — NOT DEVICE-CERTIFIED.** No physical-device runtime, audit acceptance, signed Android commercial artifact, iOS IPA or store acceptance is claimed.
