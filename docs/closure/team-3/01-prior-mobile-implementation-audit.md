# 01 — Prior mobile implementation audit (reuse, do not rebuild)

Captured on `main` at `8ccfabfe566ca0dc53d672b850ea7a1f23c50436` (2026-12-11). This audit exists so
Team 3 never starts a second mobile application beside the one that is already shipped in the tree.

## What already exists on `main`

`mobile/` is a complete Expo (SDK 58) application, 68 tracked files, not a scaffold:

- **Application**: `App.js`, `src/api.js`, `src/auth.js`, `src/db.js`, `src/sync.js`, `src/sync-scope.js`,
  `src/local-crypto.js`, `src/evidence-chunks.mjs`, `src/signoff-assurance.js`, `src/id.js`,
  `src/server-config.js`, `src/sync-access-policy.mjs`.
- **Native surfaces**: `src/components/CommandDashboard.js`, `MissionRoom.js`, `NativeMapScreen.native.js`
  (+ web variant), `LoginGate.js` (server QR/deep-link enrollment, organization picker),
  `BiometricUnlock.js`.
- **Configuration**: `app.json` (permissions, plugins, SQLCipher, network policy), `eas.json`,
  `PrivacyInfo.xcprivacy`, `gradle/android-commercial-signing.init.gradle`,
  `plugins/with-android-network-policy.js`, `backend-patch/server.mobile-login.diff`.
- **Verification tooling**: `scripts/verify-mobile.js` (79 source contracts), eight `node --test`
  suites, `scripts/release-preflight.js`, `scripts/audit-gate.js`, `scripts/dependency-upgrade-gate.js`,
  `scripts/verify-android-manifest.py`, `scripts/write-android-build-metadata.js`.
- **Documentation**: 13 documents under `mobile/docs/`, including `OFFLINE_SYNC_AND_EVIDENCE_UPLOAD.md`,
  `OFFLINE_WRITE_POLICY.md`, `REPRODUCIBLE_BUILDS.md`, `ANDROID_COMMERCIAL_RELEASE.md`,
  `MOBILE_SECURITY_RESIDUAL.md`, `VERIFICATION_SCOPE.md`.

## History: this work was merged, not pending

37 commits on `main` touch `mobile/`. The relevant merge commits, oldest to newest:
`#196`, `#222`, `#272`, `#469`, `#534`, `#540`, `#612`, `#623`, `#625`, `#667` (deep signup, native UX,
GIS/Android closure), `#703` (Sections 6/7 engineering), `#842` (server + tenant scoped offline cache
isolation, `91e6451`, 2026-12-10).

Two related branches still carry one unmerged commit each and were **reviewed, not rebuilt**:

| Branch | Commit | Disposition |
| --- | --- | --- |
| `test/mobile-mission-cache-scope-isolation-20261210` | `70f1c8a` | Superseded by `#842` on `main`; keep as history, do not re-open |
| `test/mobile-sync-live-replay-conflicts-20261210` | `4c47b62` | Replay-conflict coverage landed through the Section 7 suite; no new code needed |
| `team-3/white-label-tenant-demo-closure` | `5197dd3` | White-label/tenant demo boundaries, unrelated to mobile runtime |

## Baseline measured before any change

`cd mobile && npm ci --ignore-scripts && npm run verify`:

- `verify-mobile.js`: 79 checks, 79 `PASS`, 0 `FAIL`.
- `node --test` suites: 33 tests, 33 pass, 0 fail.
- `node scripts/audit-native-acceptance.mjs`: 16 source checks `PASS`, 5 `DEVICE_REQUIRED`
  (this tool was added by this closure; before it, permission and accessibility declarations had no
  executable gate at all).

## What this closure changed in the existing implementation

1. **Accessibility, source level** — 14 interactive elements across `App.js`,
   `CommandDashboard.js`, `MissionRoom.js`, `LoginGate.js` and `NativeMapScreen.native.js` had no
   `accessibilityRole`, and eight had no accessible name. Every interactive element now carries a role,
   an accessible name and, for toggles and navigation, an explicit `accessibilityState`.
2. **Touch targets** — `Btn`, nav items, safety rows, filter chips, priority rows, work cards, the
   login close button and the link buttons were raised to the 44pt minimum. The login close button was
   38×38.
3. **EAS production profile** — production was an empty object. It now builds an Android App Bundle
   (`app-bundle`) and an iOS `Release` configuration, which is what Play and the App Store consume.
4. **Two new acceptance tools** with their own tests: `scripts/audit-native-acceptance.mjs` and
   `scripts/reproducible-bundle.mjs` (see `02-` and `04-`). No dependency was added; no lockfile
   changed.

Nothing was rebuilt: no second app, no second sync engine, no replacement of the evidence-upload
protocol, no change to `backend/` application code.
