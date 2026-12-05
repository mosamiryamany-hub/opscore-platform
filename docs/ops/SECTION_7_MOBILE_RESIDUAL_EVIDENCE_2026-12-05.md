# Section 7 Mobile Residual Evidence

**Audited base/main SHA:** `47eff6f527215f310386a3c1534647136b329efd`  
**Candidate branch commit:** `4fb7645b800717729c88fe7322bc7dc92e4e852a`  
**Merged mobile foundation:** PR #667, `104b97ca749558adcccccda7fe46d8deb3de6c06`  
**Merged version-drift guard:** PR #679, `ad25889158151d43f9921782e2949705bde3bc42`  
**Workflow definition:** `.github/workflows/mobile-section7-residual.yml`  
**Section 7 workflow run:** [47528320300](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/47528320300)  
**Section 7 workflow SHA:** `18194d5c6c1870b14cee79329767266f5ab52cc6`  
**Section 7 result:** PASS; mobile source/policy verification and PWA cache acceptance passed, and raw artifacts were downloaded under `evidence-pack/section7-ci-47528320300/`.

## Evidence boundary

The candidate adds deterministic source/CI contracts and an explicit offline-write policy. Local evidence is retained under `evidence-pack/section7-local/`, and CI artifacts are retained under `evidence-pack/section7-ci-47528320300/`. The local run passed `32/32` mobile tests plus the existing static mobile verification and passed `4/4` PWA cache tests. The Section 7 workflow run above passed the same checks on the exact candidate SHA. These are source/CI results only. They do not prove camera/location/photo behavior, screen readers, process restart, physical network interruption, low-end performance, signing, installation, upgrade, or store acceptance.

The PR also exposed three unrelated pre-existing repository checks: Android Commercial Release failed while resolving the Foojay Gradle plugin in its own workflow, and Vercel source/contract verification failed because the committed SBOM was not reproducible on this main lineage. The Section 7 workflow itself passed. Those failures are not converted to PASS and are not silently bypassed.

The local device/signing preflight at the candidate commit found no `adb`, no `xcrun`, no `fastlane`, no Android keystore, and no `.apk`, `.aab`, or `.ipa` artifact. Those criteria remain `BLOCKED`.

## Criterion matrix

| Ledger item | Criterion | Candidate disposition | Evidence | Exact SHA / workflow identity |
|---:|---|---|---|---|
| 113 | Version alignment | CLOSED at source/CI boundary | `mobile/scripts/section7-residual.test.mjs`, `mobile/scripts/release-version-consistency.test.js` | `76a5b978...`; workflow run pending |
| 114 | QR server setup validation | CLOSED at source/CI boundary | Existing mobile verification and QR tests | `47eff6f...` baseline; candidate workflow pending |
| 115 | Base URL SecureStore protection | CLOSED at source/CI boundary | Existing mobile verification and auth/API tests | `47eff6f...` baseline; candidate workflow pending |
| 116 | Offline queue replay conflicts | PARTIAL | Conflict metadata/manual-resolution contract and replay assertions; no two-device server conflict run | `76a5b978...`; workflow run pending |
| 117 | Idempotency on resend | PARTIAL | Stable event/evidence IDs, duplicate handling and completion-recovery assertions | `76a5b978...`; workflow run pending |
| 118 | Two devices/two organizations sync | BLOCKED | Requires two distinct real test organizations and identities; none supplied in sandbox | no PASS claimed |
| 119 | Network loss mid-send | BLOCKED | Requires physical interruption and raw device/network logs | no PASS claimed |
| 120 | Session expiry with offline queue | PARTIAL | 401/403 persisted gates and same-identity policy are source-tested; physical token-expiry/recovery remains | `76a5b978...`; workflow run pending |
| 121 | Encrypt local sensitive cache | CLOSED at source/CI boundary | SQLCipher-before-statement, AES-GCM/AAD and migration guards | `76a5b978...`; workflow run pending |
| 122 | Offline write limits/product decision | PARTIAL | `mobile/docs/OFFLINE_WRITE_POLICY.md` defines writes, limits, conflict policy and storage-quota blocker; owner approval/measurement remains | `76a5b978...`; workflow run pending |
| 123 | PWA SW cache invalidation | CLOSED at source/CI boundary | `backend/test/service-worker-cache-policy.test.js` proves v2 upgrade removes only old OpsCore cache and leaves unrelated cache | `76a5b978...`; workflow run pending |
| 124 | No cross-tenant cache bleed | PARTIAL | Scope includes server/user/organization and local queries are constrained; live two-organization proof remains | `76a5b978...`; workflow run pending |
| 125 | Accessibility keyboard/screen readers | BLOCKED | Native screen-reader, focus, keyboard and touch-target acceptance requires physical devices | no PASS claimed |
| 126 | Android signed release artifact | BLOCKED | Owner-controlled signing artifact absent | no PASS claimed |
| 127 | Android install/upgrade on physical device | BLOCKED | Physical Android device and signed artifact absent | no PASS claimed |
| 128 | iOS signing/physical-device plan | BLOCKED | Apple signing and physical iOS device absent | no PASS claimed |
| 129 | Camera/location/photo permissions | BLOCKED | Static declarations exist; real Android/iOS permission acceptance absent | no PASS claimed |
| 130 | Slow device/weak network | BLOCKED | Requires measured low-end device/network run | no PASS claimed |
| 131 | App/server version drift | CLOSED at source/CI boundary | existing version guard plus candidate version test | `76a5b978...`; workflow run pending |

## Required external execution packet

To move `BLOCKED` items, run the candidate workflow at a recorded GitHub Actions run and attach its URL, raw logs, device/build identity, screenshots, and artifacts. Then execute the real-device matrix with two distinct organizations and identities. Android requires the owner-controlled signing artifact and install/upgrade evidence. iOS requires signing credentials or an explicitly recorded external dependency; until then Section 7 is not closed.

No main branch update or merge is included in this evidence package.
