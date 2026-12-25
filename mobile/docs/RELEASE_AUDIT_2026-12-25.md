# OpsCore Mobile Release Audit — 2026-12-25

## Scope and source identity

- Repository: `mosamiryamany-hub/opscore-platform`
- Clean mobile source branch: `mobile/unified-ios-android-release-main-c3363c3`
- Work branch: `work/opscore-mobile-native-release-20261225`
- Source SHA used for all builds: `591bea5852584884abc19b69384a4a7e34a01e2c`
- Main was not modified by this work. PR #1271 was not merged or changed by this work; it was already merged and is limited to `scripts/package-release.js`.
- App version: `0.1.17`
- Android package: `com.opscore.mobile`
- Android versionCode: `10017`
- iOS bundle identifier: `com.opscore.mobile`

## Evidence produced

### Android

- Preview workflow: https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/51841918819 — **success**, source SHA above.
- Candidate workflow: https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/51841921969 — **success** for source/candidate validation; commercial-release job **skipped** by design because the run was not a protected release tag.
- Candidate artifact status: `EPHEMERAL_TEST_SIGNED_NOT_COMMERCIAL`.
- APK SHA-256: `985352e554343a9ab5264d60f7e4695b1c20b99a98fc6bbefef62112b28326ea`
- AAB SHA-256: `8e929d9a49ee4c1c43545372b2d75e947faec6dfb432cc2a7efa60cd0e4daa7b`
- APK/AAB are signed with a one-run CI test certificate. They are not owner-signed commercial artifacts and are not evidence of Play Console acceptance.

### iOS

- Archive workflow: https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/51841943497 — **success**, source SHA above.
- Archive status: `UNSIGNED_BUILD_VALIDATION_ONLY`.
- Archive ZIP SHA-256: `f7d15dfa6149dd62b74300ae9560cf92bca00e18f7ed0da0810a824429f6bbf5`
- Toolchain: Xcode 26.4.1, Swift 6.3.1.
- Signing status: not signed; no Apple Distribution certificate or App Store provisioning profile was used. This is not an App Store Connect/TestFlight-ready signed archive.

## Source verification

`cd mobile && npm run verify` passed with **124 tests passed, 0 failed, 0 skipped** after installing the missing Ruby runtime required by the Podfile guard test.

The passing source suite covers, among other contracts: email/password login wiring, biometric secure-store wiring, camera/QR/barcode source contracts, encrypted evidence storage, chunked upload and idempotent retry behavior, tenant/user/server scope isolation, 401/403 handling, offline queue recovery, and native workspace API contracts.

The Android candidate CI additionally passed dependency gates, release preflight, native manifest policy checks, Gradle build, APK/AAB signature mechanics, and artifact metadata generation. The iOS CI additionally passed native source/dependency gates, CocoaPods installation, Swift language-scope checks, and unsigned device archive creation.

## Feature parity and acceptance status

The repository's current parity matrix remains a working matrix, not a closure certificate. It records **0 CLOSED**, **19 PARTIAL**, and **2 OPEN** web-surface rows. The remaining acceptance requires real Android/iOS runtime validation for login, biometric unlock, camera capture, QR/barcode scanning, gallery selection, upload/sync, permissions, offline recovery, accessibility, performance, and two-tenant isolation.

No physical Android device, iPhone, `adb`, Android emulator, or Xcode host was available in the sandbox. Therefore this execution does not claim installation, upgrade, device runtime, TalkBack/VoiceOver, measured performance, or end-to-end server synchronization evidence.

## Signing and owner requirements still blocking commercial delivery

### Android commercial APK/AAB

The protected `android-production` release path requires owner-controlled release keystore material, certificate fingerprints, a monotonic Play version-code floor, and a protected environment approval. The successful candidate run deliberately skipped the commercial job. The produced APK/AAB must not be presented as a Play-ready commercial release.

### iOS App Store Connect archive/build

The protected `ios-distribution` path requires an Apple Distribution `.p12`, its password, an App Store provisioning profile, Apple Team ID, and environment approval. The successful archive run is unsigned by design. App Store Connect upload/submission was not performed.

## Delivery files

The Android candidate artifact and iOS unsigned archive are retained as GitHub Actions artifacts in the linked runs above. Local SHA-verified copies were also downloaded during this execution; they are deliberately not committed to the source repository.

This report is an audit and handoff record. It does not promote partial parity to complete parity, and it does not claim commercial signing, store readiness, device acceptance, or production deployment.
