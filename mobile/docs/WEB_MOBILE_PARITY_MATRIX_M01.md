# Web / Android / iOS Parity Matrix — M-01

**Measured:** 2026-12-17T16:52:26.428Z  
**Observed main:** `c9cbbeb71e4ae9577543a410a6dcf57223b9b32e`

## Current verdict

**OPEN — NOT CLOSED.** PR #1115's first implementation increment is merged, but it does not establish complete functional parity across the Web, Android and iOS applications.

## Evidence accepted

- Main-head PostgreSQL 18 acceptance passed signed-tenant context, RLS/tenant isolation, PostGIS/Digital Twin, and authenticated Dispatcher Map browser checks in CI run 6561.
- A disposable signed-tenant 68-route acceptance passed in CI. This is not 68/68 certification on Production.
- Main-head native source acceptance covered permissions, accessibility contracts and offline safety contracts; these are source/CI checks, not physical-device proof.
- Android preview and candidate builds are CI candidates only. Android commercial release was skipped; iOS archive remains queued in the latest main-head snapshot.
- No owner-signed APK/AAB/IPA, Play Store/TestFlight submission or real-device acceptance is claimed.

## Required proof for each remaining surface

1. The same authenticated user/tenant workflow exists on Web, Android and iOS with matching data and permission behavior.
2. Read, create, update, delete, synchronization, retry and failure states behave consistently; sensitive actions are tenant-scoped and audited.
3. Offline and reconnect flows preserve idempotency and avoid cross-tenant leakage.
4. Accessibility, localization, camera/location runtime permissions and low-end/weak-network behavior are tested on physical devices.
5. Screenshots/video or structured UI evidence are tied to the exact build, commit, device and run ID, with failure-path proof.
6. External payment, identity, maps, telephony/contact-center, messaging and push providers are explicitly classified as sandbox/live accepted or external dependency; configuration presence alone is not acceptance.

**Device and provider verdict:** DEVICE_REQUIRED / EXTERNAL until physical-device or live-provider results are attached.
