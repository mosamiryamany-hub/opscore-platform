# Mobile final-device acceptance status — 2026-12-14

## Tested source identity

- Main SHA used for the local source suite: `e3caf0e514c12d0fbc8d517254129f66be93e48b`.
- Test host: Vercel cloud desktop Linux, 2 vCPU / 4.2 GiB RAM.
- The desktop has no `/dev/kvm`, `adb`, Android Emulator, or attached Android/iOS device. It cannot produce physical-device evidence.

## Passing source and CI checks

- `cd mobile && npm run verify`: PASS.
- `node --test scripts/sync-scope-isolation.test.mjs scripts/section7_closure_remaining.test.js scripts/android-release-config.test.js scripts/android-versioning.test.js scripts/audit-gate.test.js`: 27 passed, 0 failed.
- `node ../backend/test/item119_offline_resend_idempotency.test.js`: 5 passed, 0 failed.
- `node --test scripts/audit-native-acceptance.test.mjs scripts/reproducible-bundle.test.mjs`: 18 passed, 0 failed.
- `node scripts/release-preflight.js`: PASS for version consistency, package IDs, HTTPS-only origin, deep links, EAS profiles, manifest permissions and source wiring.
- Native audit: 16 PASS, 6 DEVICE_REQUIRED. It does not misreport signing, device installation, screen-reader or measured performance as PASS.
- PR #1023 merged to main as `e3caf0e514c12d0fbc8d517254129f66be93e48b`; Android standalone preview APK build, JS bundle inclusion and artifact upload all passed in workflow run [49227812459](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/49227812459). This is a preview APK, not an owner-signed commercial release.

## Outstanding item-by-item boundary

| Ledger item | Passing evidence | Still required before CLOSED |
|---|---|---|
| 118 — two devices / two tenants | Tenant-scope isolation tests pass; server-side tenant isolation gates run in CI. | Two physical devices, two test identities and two organizations with observed end-to-end sync. |
| 119 — network loss mid-send | Five idempotent upload/replay tests pass; replayed sync events do not duplicate state or audit rows. | Instrumented device send interrupted by airplane mode/network loss, then restored and verified. |
| 125 — keyboard / screen readers | Native audit tests validate semantics, minimum declared dimensions and failure cases for missing/undersized styles. | TalkBack and VoiceOver sessions, keyboard/focus order, and rendered measurements for all 26 interactive elements. |
| 126 — Android signed release | Preview APK build and ephemeral CI signing/source validation are available. | Owner-controlled Android release keystore and certificate verification for the commercial artifact. Ephemeral test certificates are not commercial signing. |
| 127 — Android install/upgrade | Standalone preview APK was built and uploaded. | Install and in-place upgrade from N-1 to N using the signed release artifacts on an Android device. |
| 128 — iOS signing | iOS source/export contracts and privacy manifest pass. | Apple Developer signing credentials, provisioning profile and registered iOS device install, unless owner formally excludes iOS from delivery scope. |
| 129 — runtime permissions | Manifest/source checks pass: camera and foreground location only; no background location or unneeded storage/media permissions. | Grant, deny, revoke and re-grant camera/location/photos permissions while observing real runtime prompts on device. |
| 130 — low-end / weak network | Offline queue, retry/backoff, identity isolation and idempotency source tests pass. | Measured frame times/memory on supported low-end hardware with throttled network and sync recovery evidence. |

## Truth boundary

These eight items remain BLOCKED. Source/CI success is recorded as supporting evidence only; it is not substituted for physical-device, owner-signing or measured-performance acceptance. No ledger state is changed by this document.

## Additional live PostgreSQL HTTP evidence

On the isolated Neon Preview branch, workflow run [49232230279](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/49232230279) passed all 33 PostgreSQL HTTP acceptance checks on PostgreSQL 18.7. In particular:
- Two independent tenant sessions remained isolated.
- The mobile offline-sync HTTP test applied an event once, replayed it as a duplicate, rejected altered-payload reuse as an idempotency conflict, and kept cross-tenant targets isolated.
- Exact-target fixture cleanup removed only the tracked synthetic users, organizations and throttle keys.

This strengthens the server-side evidence for items 118 and 119, but it is not a substitute for two physical devices or an actual device network interruption. Those two items remain BLOCKED pending their stated device sessions.

## Additional retained Android and cross-platform artifacts

- Android candidate build [run 49231815020](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/49231815020), artifact [opscore-android-ci-test](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/49231815020/artifacts/16725254351): APK and AAB built and signature-verified with a one-run ephemeral CI certificate. Metadata explicitly says `EPHEMERAL_TEST_SIGNED_NOT_COMMERCIAL`; package `com.opscore.mobile`, version `0.1.17`, versionCode `10017`. This does not satisfy the owner-keystore requirement for item 126.
- Native audit [run 49231815011](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/49231815011), artifact [native acceptance report](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/49231815011/artifacts/16724209946): 26 interactive elements classified; 16 PASS, 0 FAIL, 6 DEVICE_REQUIRED.
- Reproducibility [run 49231815011](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/49231815011), artifact [reproducible build report](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/49231815011/artifacts/16725632766): two clean installs identical; Android, iOS and Web no-bytecode exports identical. Hermes bytecode differed and is explicitly not claimed reproducible.

## Exact PR-head revalidation (2026-12-14)

On PR #1025 head `94a429ad730cc7115003eb0bd58cdfd5cd018f4b`:
- Team 3 mobile acceptance run [49233619818](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/49233619818) completed successfully. Native acceptance artifact: [16726840420](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/49233619818/artifacts/16726840420). Reproducibility artifact: [16725883489](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/49233619818/artifacts/16725883489).
- Standalone Android preview APK build run [49233619899](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/49233619899) completed successfully, including verification that the React Native bundle is packaged in the APK. Artifact: [16726198150](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/49233619899/artifacts/16726198150). This is a preview build, not owner-signed commercial release evidence and not a physical-device installation test.
- Vercel source verification, keyless Cosign acceptance, deploy-bound PostgreSQL 18/PostGIS HTTP/RLS acceptance and Vercel contract verification completed successfully in [run 49233619907](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/49233619907).

These exact-head CI results strengthen engineering evidence only. They do not satisfy the explicitly listed physical-device, Apple signing, owner-keystore, TalkBack/VoiceOver, or measured weak-network requirements. The eight mobile items remain BLOCKED until those real-world acceptance inputs are attached.
