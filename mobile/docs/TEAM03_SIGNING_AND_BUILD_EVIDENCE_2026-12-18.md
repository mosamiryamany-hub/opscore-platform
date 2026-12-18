# Team 03 — Signing and build evidence (Android / iOS)

**Date:** 2026-12-18
**Main SHA:** `1dbfc51e7d29fe8fa39234b999999197894c8ed9`
**Verdict: no commercial artifact exists. Android = OWNER_REQUIRED, iOS = OWNER_REQUIRED.**

## 1. Android

**Workflow:** `.github/workflows/mobile-android-commercial-release.yml`

Two jobs, and only one of them ran on main:

| Job | Trigger | Result on `1dbfc51e` (run 50246666287) |
|---|---|---|
| `candidate-validation` | pull_request, workflow_dispatch, push to main | **success** |
| `commercial-release` | `push` of a tag matching `opscore-mobile-v*` | **skipped** |

The candidate job explicitly builds with a one-run ephemeral test certificate and uploads it under the step name *"Upload ephemeral Release evidence (not a commercial artifact)"*. It is a compile/sign-mechanics proof, **not** a distributable APK/AAB and **not** commercial signing.

The commercial job fails closed unless all of the following exist. Measured on 2026-12-18:

| Required input | Kind | Measured state |
|---|---|---|
| `ANDROID_RELEASE_KEYSTORE_BASE64` | secret | **absent** from `gh secret list` (30 secret names, none `ANDROID_RELEASE_*`) |
| `ANDROID_RELEASE_KEY_ALIAS` | secret | **absent** |
| `ANDROID_RELEASE_KEY_PASSWORD` | secret | **absent** |
| `ANDROID_RELEASE_STORE_PASSWORD` | secret | **absent** |
| `ANDROID_RELEASE_KEYSTORE_TYPE` (`JKS` or `PKCS12`) | variable | **absent** from `gh variable list` (6 vars, none `ANDROID_*`) |
| `ANDROID_RELEASE_CERT_SHA256` | variable | **absent** |
| `ANDROID_TEST_CERT_SHA256` | variable | **absent** |
| `ANDROID_MIN_VERSION_CODE` | variable | **absent** |

The workflow also enforces: tag commit must be an ancestor of `main`; `versionCode` must be strictly greater than `ANDROID_MIN_VERSION_CODE`; release and test certificate fingerprints must differ (64 hex each).

**Owner action to produce a signed APK/AAB:** create the keystore, push the four secrets and four variables above, then dispatch a release by pushing a tag `opscore-mobile-v<version>` on a commit that is on `main`.

## 2. iOS

| Item | State on `1dbfc51e` |
|---|---|
| Unsigned native archive validation (`.github/workflows/mobile-ios-archive-validation.yml`, macos-26, Xcode 26.4.1) | **success** — run 50246666294 |
| Commercial distribution workflow | **not on main** — exists only inside draft PR #1130 (`head 0b7cabf577406c4c43a25d1f435eb9cea268cd2d`, 2 files, +248/+0 and +39/+0) |
| PR #1130 gate state | mergeable=true, `mergeable_state=behind` (base `313fb739`, main has moved), checks 23 success / 8 skipped |
| Commercial signing inputs | **none present**: no `.p12`, no `.mobileprovision`, no Distribution certificate, no App Store Connect key in the sandbox; `~/.apple` empty |

Per its own specification, `mobile-ios-commercial-release.yml` emits a signed IPA only when **all** hold: the ref is an `opscore-mobile-v*` tag whose commit is an ancestor of `main`; input `run_mode = signed-ipa`; the caller types `I_AUTHORIZE_IOS_DISTRIBUTION_SIGNING`; the protected environment `ios-distribution` approves; and these environment secrets exist:

- `IOS_DISTRIBUTION_CERTIFICATE_P12_BASE64`
- `IOS_DISTRIBUTION_CERTIFICATE_PASSWORD`
- `IOS_DISTRIBUTION_PROFILE_BASE64`
- `IOS_TEAM_ID`

It verifies profile team, bundle id `com.opscore.mobile`, expiry, distribution entitlement, code signature, embedded profile and IPA SHA-256, and removes the temporary keychain at job end. It deliberately does not submit to App Store Connect — so TestFlight/App Store remain a separate, owner-driven step even after a signed IPA exists.

**Owner action for iOS:** create the protected `ios-distribution` environment with required reviewers, add the four environment secrets, then rebase/review PR #1130 (it is behind main) and run the workflow on a tag that is on `main`.

## 3. Build evidence actually produced in this session

| Artifact | Produced? | Evidence |
|---|---|---|
| Signed APK / AAB | **no** | no keystore, no `javac`, no `gradle`, no `ANDROID_HOME` in this host |
| Signed IPA | **no** | Linux host, no `xcodebuild`, no certificate |
| Device install | **no** | no device, no `adb` |
| Local JS test suite on clean main | **yes** | `cd mobile && npm run verify` → **107 tests, 107 pass, 0 fail** (`VERIFY_RC=0`) once `ruby` 3.2.3 is present; the earlier 106/1 run was an ENOENT on the missing interpreter (D-01, resolved) |
| CI candidate validation on main | **yes** | run 50246666287 (`candidate-validation` success) |
| CI unsigned iOS archive on main | **yes** | run 50246666294 (success) |

## 4. Scope guards respected

No change to backend, PostgreSQL, SQL migrations, Neon, Vercel or B2. No production deployment. No edit to the central closure ledger. No merge into `main`.


## 5. Re-measurement against current main and current PR head (2026-12-18)

- Current `main` was re-read through the GitHub commit endpoint: `1dbfc51e7d29fe8fa39234b999999197894c8ed9`. It matches PR #1134's declared base SHA; no baseline drift was observed during this execution.
- PR #1134 head: `d993e8fd9e833fe894848f006e792e514629e70e`.
- Current PR-triggered Android commercial workflow run `50250885935`: `candidate-validation=success`; `commercial-release=skipped`. The candidate build uses a one-run ephemeral test certificate and is explicitly not a commercial release.
- Current Android preview run `50250885980`: `android-preview=success`; artifact `opscore-mobile-android-preview`, GitHub artifact ZIP digest `sha256:e1b32de5a636a9e3f6fb20efaa2bdad9a84130323bf6b35c43c708f30ce146d5`. This is a preview APK, not a commercial signed artifact.
- Current iOS archive run `50250885976`: `ios-unsigned-archive=success`; artifact `opscore-ios-unsigned-archive-50250885976-d993e8fd9e833fe894848f006e792e514629e70e`, ZIP digest `sha256:4761e458df4547d220b164b1b84a95e5870c4ed1f8567831cbf25a69d4e56275`. This is explicitly unsigned.
- Current Team 03 acceptance run `50250885987`: source acceptance and reproducibility jobs passed; deployed-release identity recording was skipped because this is a PR, not a merged release commit.
- Current Section 7 residual acceptance run `50250885997`: contract and deterministic PWA checks passed. Neither run proves physical-device acceptance.
- The prior iOS commercial workflow PR #1130 static guard passed (run `50244889133`), but its signed-IPA job was skipped. The workflow has now been recreated from the current main baseline in draft PR #1138; its fresh checks are running. No signed IPA exists.
- GitHub artifact ZIP digests above identify the downloaded artifact archives, not the inner APK/IPA file hashes. Do not substitute them for APK/AAB/IPA SHA-256 evidence.

**Current release verdict remains unchanged:** no owner-signed Android APK/AAB, no signed iOS IPA, no physical-device execution, and no store distribution acceptance have been demonstrated.
