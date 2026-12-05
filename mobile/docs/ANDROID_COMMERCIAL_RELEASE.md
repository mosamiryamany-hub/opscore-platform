# OpsCore Android commercial release (candidate process)

This document describes the signed Android candidate pipeline. It does not claim that a signed artifact, store submission, physical-device acceptance, or release qualification has already occurred.

## Version identity

`mobile/package.json` is the release version source of truth. Run `node mobile/scripts/bump-version.js MAJOR.MINOR.PATCH` from the repository root for each candidate. The command requires a strictly increasing stable SemVer and updates `mobile/package.json`, the root version in `mobile/package-lock.json`, `mobile/app.json`, `mobile/app.json`'s Android `versionCode`, and `mobile/src/api.js`'s `MOBILE_VERSION` together. The Android code formula is `major * 1,000,000 + minor * 10,000 + patch`; minor must be at most 99, patch at most 9,999, and the resulting code must be within Android's 2,100,000,000 limit. `release-preflight.js` fails on drift. Before first Play upload, the owner must verify the resulting code is greater than every code already accepted by Google Play; the release workflow additionally requires the `ANDROID_MIN_VERSION_CODE` environment variable and rejects a non-increasing code.

Current source candidate: version `0.1.17`, package `com.opscore.mobile`, derived Android `versionCode` `10017`. This is the source candidate only, not evidence of a Play Console history check, commercial signing, device acceptance, or release qualification.

## Workflow and artifact

`.github/workflows/mobile-android-commercial-release.yml` is independent from `mobile-android-preview-apk.yml`. Pull requests and the explicit `workflow_dispatch` candidate mode run source/config checks, prebuild and an ephemeral-test-certificate Release build; neither path receives commercial signing secrets. Candidate validation uploads a short-retention, explicitly named test-only evidence artifact containing the APK/AAB, merged manifests, signature reports, metadata, and SHA-256 file. Commercial builds run only for a `push` event whose tag is `opscore-mobile-v<package-version>`, after the commit is reachable from `main`, and in the protected GitHub Environment `android-production`. The commercial job condition includes `github.event_name == 'push'`, so a manual dispatch cannot enter the release path. Configure required reviewers on that environment before enabling the workflow. The commercial workflow builds a release APK and AAB, verifies their signatures, creates a metadata JSON and SHA-256 file, and uploads them as a GitHub Actions artifact; it does not publish to Google Play or perform Production writes.

The workflow is fail-closed: it requires a clean dependency audit, a monotonically increasing version code, all signing values, an owner-pinned release-certificate fingerprint, and a distinct test-certificate fingerprint. The generated APK/AAB is a signed candidate, not device acceptance or authorization to distribute.

## GitHub Environment configuration (owner action)

Create protected environment `android-production`, require independent reviewer approval, and configure these **Secrets** there:

- `ANDROID_RELEASE_KEYSTORE_BASE64`: base64 encoding of the owner-approved JKS or PKCS12 release/upload keystore.
- `ANDROID_RELEASE_STORE_PASSWORD`
- `ANDROID_RELEASE_KEY_ALIAS`
- `ANDROID_RELEASE_KEY_PASSWORD`

Configure these non-secret **environment variables**:

- `ANDROID_RELEASE_KEYSTORE_TYPE`: exactly `JKS` or `PKCS12`.
- `ANDROID_RELEASE_CERT_SHA256`: approved release certificate SHA-256 fingerprint, hex with or without colons.
- `ANDROID_TEST_CERT_SHA256`: fingerprint of the separately held test key, used to prevent configuration of the same certificate as commercial release. PR validation generates a one-run ephemeral test certificate instead; its fingerprint is not stored or uploaded.
- `ANDROID_MIN_VERSION_CODE`: highest Android `versionCode` already released/accepted; the candidate must be greater.

Do not paste private keys or passwords into chat, tickets, commits, workflow inputs, or logs. These instructions do not set any GitHub secret or environment variable.

## Key generation, custody, backup, rotation

Generate the test key and commercial key as separate keypairs, with separate aliases, passwords, files, certificate fingerprints, GitHub Environments, and access lists. Never sign a commercial artifact with the test key. Keep an encrypted offline backup of the commercial keystore in at least two separately controlled locations with access logging; store the recovery passwords separately in an approved secrets manager. Verify a restore of the encrypted backup in a controlled, non-production procedure before release; never attach the keystore to the Actions artifact.

Use least-privilege GitHub Environment access, require a second reviewer, restrict tag creation, and rotate GitHub secret values immediately after suspected exposure. Record certificate fingerprints and custody changes, not passwords, in the handover record. A lost or compromised Android application signing key can prevent users from installing updates. For Google Play App Signing, follow Google's supported upload-key reset or app-signing-key upgrade process; for direct APK distribution, coordinate any signing-key rotation with Android's platform rules and installed-user upgrade path before changing the signer. Do not silently substitute a new key.

The workflow decodes the keystore only under `$RUNNER_TEMP`, sets restrictive file permissions, passes values through environment variables, and deletes the temporary file in an always-run cleanup step. Workflow logs and artifacts must be checked for leakage before handover.

## Security and permission review

The app uses the fixed Android application ID `com.opscore.mobile`, HTTPS-only origin validation, a custom `opscore` scheme, SQLCipher for its local SQLite database, and SecureStore for credentials/server origin. A local Expo config plugin sets `android:usesCleartextTraffic="false"` on the generated main manifest; this does not add certificate pinning or custom trust anchors, and HTTPS server certificates must chain to Android's system trust store. Android cloud backup is disabled. The tracked app requests foreground coarse/fine location and camera; permissions for media-library/storage access, microphone, and overlay are explicitly blocked because the app uses camera capture rather than library selection or audio. The generated manifest is checked in CI.

The current `npm audit` gate runs both full and production dependency trees and now resolves the transitive `cross-spawn` path to `7.1.2` through the explicit `mobile/package.json` override and lockfile. The former Critical advisory [GHSA-ghv9-86vm-4v8m](https://github.com/advisories/GHSA-ghv9-86vm-4v8m) was reproduced at `7.0.6` before the change and is absent from both post-change audit reports. No audit exception or `npm audit` bypass is used.

The current `App.js` exposes a server-origin field on the login screen, persists a validated HTTPS origin through the operating-system secure store, reloads it during login and application bootstrap, and handles both initial and runtime `opscore://server/...` invite links. Source wiring is covered by `android-release-config.test.js`, `server-config.test.js`, and `release-preflight.js`; this is source-level evidence, not physical-device acceptance.

Server switching is fail-closed while an authenticated session exists: changing to a different origin requires sign-out first. Offline sync scopes bind the normalized server origin, user ID, and organization ID, preventing a queue created for one server from being selected for another. Queued actions/evidence saved under any other server/account scope—including older rows created before server-origin scoping—remain preserved, are counted in Sync Center without exposing their payloads, and are deliberately excluded from the active automatic sync until the original server/account is explicitly selected and verified. Do not describe these controls as device-qualified until physical-device tests cover QR links, sign-out/switch/sign-in, old-queue preservation, and offline replay on two distinct test servers.

## Evidence boundary and remaining acceptance

A PR source check, Expo prebuild, manifest check, dependency audit, artifact signature, and checksum are distinct evidence types. No one substitutes for the other. The required physical-device qualification remains: clean install; upgrade over the immediately prior signed build with application data preserved; failed/partial update and safe rollback; connection to an authorized non-production self-hosted OpsCore server; address change/health validation; expired-session handling; permission grants/denials; and offline queue/evidence synchronization and recovery. Record device model, Android version, app versions/versionCodes, timestamps, artifact SHA-256, and sanitized results. Never describe an emulator or a Debug APK as physical-device or commercial-release proof.

There is no owner-approved signing key in GitHub Secrets and no connected Android device. A candidate CI run and test-certificate evidence artifact may exist, but they are not commercial signing or device-acceptance evidence. Release qualification therefore remains **BLOCKED** until the environment configuration, dependency gate, server-config UI, and device evidence are complete.
