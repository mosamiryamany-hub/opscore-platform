# M-01 — initial web-to-mobile parity matrix

**Status:** INCOMPLETE / WORKING MATRIX — NOT A CERTIFICATE  
**Mobile codebase:** one Expo React Native application shared by Android and iOS.  
**Source baseline for this matrix:** current main web entry points and existing cross-platform capability inventory.  
**Rule:** a shared API client, native navigation item or page shell does not establish parity. Each row remains OPEN until the mobile flow and negative authorization tests pass on both platforms.

| Web page / surface | Android current surface | iOS current surface | Status | Remaining acceptance |
|---|---|---|---|---|
| `backend/web/index.html` | Command dashboard + enterprise navigation | Same shared source | PARTIAL | Home information architecture, every web surface link and role-dependent content mapped and tested. |
| `control-plane.html` | Control Plane snapshot, anomaly/flag view, Safe Mode gate | Same shared source | PARTIAL | Full control panels, admin actions, audit and owner/admin device tests. |
| `control-rooms.html` | Operations read-only workspace | Same shared source | PARTIAL | All nine room cards, data sources, workflows and role boundaries mapped individually. |
| `control-room.html` | No separately mapped native surface | Same shared source | OPEN | Confirm route purpose and map every control/action, authorization boundary and audit event. |
| `executive-command-room.html` | Command Dashboard is related but not proven equivalent | Same shared source | OPEN | Executive KPIs, portfolio drill-down, approvals, escalation and tenant/sector scope. |
| `workflow-command-room.html` | Workflow registry, version history and no-write transition preview | Same shared source | PARTIAL | Full authoring/version management, role-denial tests and native-device acceptance; no workflow execution is exposed by this screen. |
| `decision-simulation-room.html` | Rollback-only scenario selector and result digest view | Same shared source | PARTIAL | Server runtime enablement, scenario-by-scenario PostgreSQL proof, before/after comparison, result evidence and native-device acceptance. No physical twin/load/provider claim. |
| `offline.html` | Sync Center is related but not full page parity | Same shared source | PARTIAL | Offline policy, supported operations, conflict resolution, retry/dead-letter and recovery behavior mapped control-by-control. |
| `digital-twin-room.html` | Digital Twin snapshots/integrity | Same shared source | PARTIAL | Live data freshness, scenario modelling, compare/replay, geospatial layers and device acceptance. |
| `contact-center.html` | Not yet equivalent to customer chat surface | Same shared source | OPEN | Customer chat start, messages, language/consent, AI response, human handoff and provider state. |
| `contact-center-room.html` | Handoff queue, claim, transcript, assigned reply/resolve, supervisor roster/activity, CRM search/profile/link and reassignment | Same shared source | PARTIAL | Full audit drill-down, customer consent/language/AI message lifecycle, realtime provider state, complete failure paths and omnichannel device acceptance. |
| `supply-chain.html` | WMS stock/warehouse/PO screens | Same shared source | PARTIAL | Cycle counts, returns, picking/packing, receiving edge cases, supplier lifecycle, offline operation and barcode scanning. |
| `store.html` | Customer-scoped catalogue, cart and order submission | Same shared source | PARTIAL | Categories/promotions, payment, cancellation/refund, shipment events, checkout retries and provider webhooks. |
| `portal.html` | Separate customer sign-in, overview, work orders, appointments, order history and appointment reschedule | Same shared source | PARTIAL | Cases, conversations, service evidence, documents/invoices, shipment/returns and notification preferences. |
| `customer-admin.html` | No equivalent native admin workflow | No equivalent native admin workflow | OPEN | Invite/revoke/customer-access administration with owner/admin authorization and audit. |
| `dispatcher-map.html` | Existing native MapLibre map is a related surface | Same shared source | PARTIAL | Exact dispatcher layers, assignments, geofences, route contracts, location permission and offline map behavior. |
| `verify/release.html` | No native release verification surface | No native release verification surface | OPEN | Signed release identity, SBOM/provenance and evidence navigation. |
| `verify/database.html` | No native database verification surface | No native database verification surface | OPEN | Read-only database health and evidence drill-down with strict admin scope. |
| `verify/deployment.html` | No native deployment verification surface | No native deployment verification surface | OPEN | Deployment/source SHA and health evidence. |
| `pricing.html` | No native pricing/plan management surface | No native pricing/plan management surface | OPEN | Current plans, currency/tax disclosures, subscriptions and provider acceptance. |
| `security.html`, `privacy.html`, `refund.html`, `legal.html`, `terms.html` | No native legal/help center parity | No native legal/help center parity | OPEN | Approved content, versioning, locale review, consent and links. |

## Native surfaces already present before M-01

- CommandDashboard, MissionRoom, NativeMapScreen, NotificationsCenter, SyncCenter, LoginGate and BiometricUnlock are pre-existing shared React Native/Expo surfaces. This task reuses them; it does not count their original existence as new delivery.
- The existing cross-platform matrix also records field operations, GIS, offline queue, evidence capture, identity, tenant isolation, external providers, finance, workflows, AI and observability. Their native source presence remains unqualified unless the specific web-to-native workflow and negative tests are attached to a release SHA.

## M-01 increment delivered on branch

- Commerce Store and Customer Portal use a separate customer HttpOnly cookie session; no bearer token is returned to JavaScript.
- Warehouse UI reads authoritative WMS data and includes stock adjustment, transfer, purchase-order approval and goods receipt workflows.
- Contact Center handoff operations plus supervisor roster/activity, CRM customer search/linking and reassignment; Control Plane snapshot/Safe Mode; read-only operations/finance/workflow/decision views; Digital Twin snapshot/integrity; and governed AI proposal review are added.
- Mobile source-contract and HTTP portal-session tests were added to `npm run verify`.

## Evidence required to change a row to CERTIFIED

1. Exact web route/page and each visible control mapped to native screen/action.
2. Exact API handler, method, authorization scope, tenant/sector/site binding and data contract.
3. Positive and negative API tests on isolated PostgreSQL, including tenant substitution and role denial.
4. Android and iOS workflow tests on the exact same source SHA; device-only permissions/camera/GPS/network tests recorded separately.
5. Screenshots/video or structured UI evidence tied to the run ID and SHA, plus failure-path proof.
6. External payment, messaging, map, identity and push providers classified as sandbox/live accepted or external dependency — never inferred from configuration presence.

**Current verdict: OPEN — initial parity surfaces added; full web parity is not established.**

## 17 December 2026 — current-main evidence appendix

**Measured main:** `c9cbbeb71e4ae9577543a410a6dcf57223b9b32e`.

- PR #1115's first native increment is merged; it does not establish complete functional parity.
- Main-head PostgreSQL 18 acceptance passed signed-tenant context, RLS/tenant isolation, PostGIS/Digital Twin and authenticated Dispatcher Map browser checks. Disposable 68-route acceptance passed in CI, not on Production.
- Native source acceptance and preview/candidate builds are engineering evidence only. Android commercial signing was skipped and main-head iOS archive run #50103797786 ended cancelled.
- No owner-signed store artifact or real-device acceptance is claimed.
- The proposed closure ledger now records 233 CLOSED / 1 PARTIAL / 0 OPEN / 8 BLOCKED: item 38 is CLOSED for Production migration parity only; item 41 remains PARTIAL for Production workload/query-plan acceptance. This documentation PR has not merged.

The surface-by-surface matrix above remains the working acceptance inventory. Each row still requires matching Web/Android/iOS workflows, authorization and failure-path proof, offline/reconnect idempotency, accessibility and localization, physical-device evidence, and applicable live-provider round trips. **Verdict: OPEN — NOT CLOSED.**
