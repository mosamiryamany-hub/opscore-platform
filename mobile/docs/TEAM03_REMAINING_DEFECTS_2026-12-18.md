# Team 03 — Remaining defects and open items (with reproduction)

**Date:** 2026-12-18
**Main SHA:** `1dbfc51e7d29fe8fa39234b999999197894c8ed9`
**Counts: 0 reproducible source defects (D-01 resolved by host provisioning) · 5 remaining unproven web/native parity surfaces · 3 evidence/process defects · 20 device-required rows.**

---

## D-01 — RESOLVED (was host provisioning, never a product defect)

**File:** `mobile/scripts/ios-podfile-swift6-location-guard.test.js:74`
**Test name:** `actual Ruby hook evaluation changes ExpoLocation configurations only`

Original observation (2026-12-18, first run): `npm run verify` → 107 tests, 106 pass, 1 fail with `spawnSync ruby ENOENT`. That was the sandbox missing the `ruby` interpreter, not a source defect.

**Re-measured after installing ruby 3.2.3 in the same sandbox:**

```
ruby -v                       -> ruby 3.2.3 (2024-01-18 revision 52bb2ac0a6) [x86_64-linux-gnu]
npm run verify                -> VERIFY_RC=0   tests 107   pass 107   fail 0   skipped 0
node --test scripts/ios-podfile-swift6-location-guard.test.js -> tests 9 pass 9 fail 0
```

`pod` is still absent, so `pod install` cannot run here, but `pod install` requires macOS anyway (it shells out to `xcodebuild -showsdks`); on the CI macOS runner both `pod` and `ruby` exist and the suite is green.

No test was skipped, weakened or edited to reach this result. The guard still evaluates the real Ruby hook.

---

## D-02 (P1) — 5 web surfaces remain without proven native equivalence

Remaining open surfaces from the parity matrix: rows 4, 10, 20 and 21; row 21 covers five legal/help pages. Executive Command, Customer Access Administration and Release & Trust now have source-level native workspaces, but remain PARTIAL pending role, runtime and device evidence.

| Web surface | Gap |
|---|---|
| `control-room.html` | no mapped native surface |
| `executive-command-room.html` | Executive Command source workspace added; full KPI/drill-down and device equivalence still unproven |
| `contact-center.html` | customer chat surface missing |
| `customer-admin.html` | Customer Access Administration source workspace added; device/audit acceptance remains partial |
| `verify/release.html` | Native read-only Release & Trust view added; signed artifact/device acceptance remains open |
| `verify/database.html` | Native read-only database-security view added; evidence drill-down/device acceptance remains open |
| `verify/deployment.html` | Native read-only deployment identity view added; device acceptance remains open |
| `pricing.html` | no native plan/pricing surface |
| `security.html`, `privacy.html`, `refund.html`, `legal.html`, `terms.html` | no native legal/help parity |

Reproduction: `git ls-tree --name-only origin/main:backend/web | grep html` lists 21 pages; compare against `mobile/src/components/` (CommandDashboard, MissionRoom, NativeMapScreen, NotificationsCenter, AssetScanner, BiometricUnlock, EnterpriseWorkspace, LoginGate).

---

## D-03 (P0, OWNER_REQUIRED) — no commercial Android artifact can be produced

`mobile-android-commercial-release.yml` → job `commercial-release` is **skipped** on every non-tag run (observed: run 50246666287 on `1dbfc51e`). All four `ANDROID_RELEASE_*` secrets and all four `ANDROID_*` variables are absent from the repository.

Reproduction:

```
gh run view 50246666287 --json jobs --jq '.jobs[]|.name+" "+.conclusion'
# candidate-validation success
# commercial-release skipped
gh secret list | grep ANDROID   # no rows
gh variable list | grep ANDROID # no rows
```

---

## D-04 (P0, OWNER_REQUIRED) — iOS commercial workflow is not on main

`mobile-ios-commercial-release.yml` and `mobile/docs/IOS_DISTRIBUTION_SIGNING.md` exist only in draft PR #1130 (`head 0b7cabf577`, `mergeable_state=behind`, 23 checks success / 8 skipped). No `ios-distribution` environment secrets exist and no Distribution certificate is present in the sandbox.

---

## D-05 (P2) — the release parity matrix on main carries a stale baseline

`docs/release/WEB_MOBILE_FEATURE_PARITY_MATRIX_2026-12-16.md` declares **"Main SHA at authoring: `8ce325155a8bce708aeb99c4307ca67016ed2d6d`"**, five `main` moves behind the current `1dbfc51e`. Its rows still list PRs #1083/#1085/#1086/#1077/#1088 as "must land on main" although those PRs are closed. Treat it as historical, not as current evidence.

---

## D-06 (P2) — the M-01 matrix self-declares as not a certificate

`mobile/docs/WEB_MOBILE_PARITY_MATRIX_M01.md` header: *"Status: INCOMPLETE / WORKING MATRIX — NOT A CERTIFICATE"*. Its rows have not been re-graded since PR #1115 merged `c98d5fa9`. This file (`TEAM03_WEB_MOBILE_PARITY_MATRIX_2026-12-18.md`) re-measures it without promoting anything.

---

## D-07 (P2) — device acceptance document is four days stale

`mobile/docs/FINAL_DEVICE_ACCEPTANCE_20261214.md` is tied to `e3caf0e514c12d0fbc8d517254129f66be93e48b`. Items 118, 119, 125–130 are still open on `1dbfc51e`; see the device test matrix for the current per-item statement.

---

## D-08 (P3, no code impact) — sandbox cannot build or measure

`javac`, `gradle`, `xcodebuild`, `pod`, `eas`, `adb` are all absent and `ANDROID_HOME` is unset on the execution host, so no signed artifact and no measurement can be produced outside CI. This is a capability boundary, not a product defect, but it caps what a local "PASS" can ever mean.
