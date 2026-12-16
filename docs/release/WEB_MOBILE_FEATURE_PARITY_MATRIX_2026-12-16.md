# Web ↔ Mobile Feature Parity Matrix

**Date:** 2026-12-16  
**Main SHA at authoring:** `8ce325155a8bce708aeb99c4307ca67016ed2d6d`  
**Rule:** CLOSED only with evidence on main + production or device as required. No mock closures.

## Production (Web)

| Check | Result |
|---|---|
| Main SHA | `8ce325155a8bce708aeb99c4307ca67016ed2d6d` |
| Production `sourceCommit` | `8ce325155a8bce708aeb99c4307ca67016ed2d6d` (matched after Vercel CLI prod deploy) |
| Deployment | `dpl_28Fgc8eccF2uyTRgSuzVp5AyjKcL` (may advance on later deploys) |
| `/api/health` | healthy / postgres |
| Critical pages HTTP 200 | `/`, `/control-plane.html`, `/contact-center.html`, `/portal.html`, `/verify/release.html` |
| `/api/verify/release` status | **UNVERIFIED** — identity SHA matched; isolation/PITR/signed-route/acceptance evidence packages not PASS |
| Git auto-deploy | **BLOCKED** — Vercel GitHub App lacks write access to repo |

## Open recovery PRs (must land on main)

| PR | Feature | Gate status (live-tracked) |
|---|---|---|
| #1083 | Native multi-provider OIDC + device crypto | Rebased; API inventory registered for mobile-start/exchange |
| #1085 | Tenant-scoped operational QR/barcode | Rebased onto main |
| #1086 | In-app notifications inbox | Rebased onto main |
| #1077 | CI YAML subset parser (no Ruby) | Rebased; awaiting full required checks |
| #1088 | Post-V6 evidence docs | Rebased; awaiting full required checks |

## Matrix (selected enterprise surfaces)

| Web Feature | Android | iOS | Evidence | Status |
|---|---|---|---|---|
| Control Plane / auth session | Session via API + secure store | same | unit/contract tests on main | PARTIAL — full OIDC providers in #1083 |
| Email/password login | Present | Present | mobile verify scripts | PARTIAL |
| Google/Apple/Microsoft/GitHub OIDC | #1083 | #1083 | blocked until PR merge + live IdP config | BLOCKED (merge + owner IdP credentials) |
| Contact center | Web full | Mobile subset / deep link | web pages live 200 | PARTIAL on mobile |
| Work orders + gallery evidence | On main (`b9cd2fc`) | On main | merged to main | PARTIAL — device camera DEVICE_REQUIRED |
| QR / barcode scan | #1085 | #1085 | PR open | BLOCKED until merge |
| Notifications inbox | #1086 | #1086 | PR open | BLOCKED until merge |
| Maps / GIS / Digital Twin | Web surfaces live | Mobile map subset | web 200 | PARTIAL — native maps DEVICE_REQUIRED |
| Supply chain / PO | Web | Mobile read paths limited | main | PARTIAL |
| Release proof page | Live | N/A (web) | `/verify/release.html` | PARTIAL (status UNVERIFIED) |
| Android release APK (no Metro) | CI verifier `verify-android-apk-bundle.py` | N/A | workflow exists; device install not proven here | DEVICE_REQUIRED |
| iOS Archive | CI ios-unsigned-archive | — | often fails Swift concurrency on Expo pods | PARTIAL / FAIL until green |

## APK “Unable to load script” control

- Preview workflow builds `assembleRelease` and runs `mobile/scripts/verify-android-apk-bundle.py`.
- Commercial workflow builds `assembleRelease` + `bundleRelease`.
- **Policy:** no APK is closed without (1) embedded Hermes/JS bundle verification, (2) clean install on a physical device with Metro stopped, (3) documented Logcat absence of `loadJSBundleFromAssets` failure.

## Honest closure line

- **Web product code on Production SHA match:** YES for `8ce32515…`
- **Web commercial/production certification:** NO (`UNVERIFIED`)
- **Mobile feature unification on main:** NO until #1083/#1085/#1086 merge green
- **Device certification:** DEVICE_REQUIRED
