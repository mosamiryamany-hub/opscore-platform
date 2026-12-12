# 04 — Device permissions, accessibility and compatibility (static audit)

Tool: `mobile/scripts/audit-native-acceptance.mjs`. Result: `native-acceptance-audit.json` in this
directory. CI job: `native-source-acceptance`.

Scope statement carried by the report itself: **`SOURCE_CONTRACT_ONLY`**. The tool reports device,
signing, store and measured-performance acceptance as `DEVICE_REQUIRED` and never as `PASS`; a test in
`audit-native-acceptance.test.mjs` fails if a device check ever reports `PASS`.

## Result on this branch

`16 PASS · 0 FAIL · 5 DEVICE_REQUIRED`, 26 interactive elements scanned.

### Permissions (item 129 static half)

| Check | Result |
| --- | --- |
| Android declares only `ACCESS_COARSE_LOCATION`, `ACCESS_FINE_LOCATION`, `CAMERA` | PASS |
| Media, storage, overlay, audio and background-location permissions explicitly blocked | PASS (8 permissions) |
| Camera plugin cannot record audio, barcode scanning on | PASS |
| No background-location permission, flag or iOS background mode | PASS |
| `android:usesCleartextTraffic=false` enforced by the manifest plugin | PASS |
| `allowBackup=false` + secure store excluded from backup | PASS |
| Four iOS usage descriptions present (location, camera, photo library, Face ID) | PASS |
| `PrivacyInfo.xcprivacy` declares tracked APIs with reason codes and `NSPrivacyTracking=false` | PASS |

### Accessibility (item 125 static half) — and what was fixed

| Check | Before | After |
| --- | --- | --- |
| Every interactive element has an accessibility role | FAIL — 12 of 26 | PASS — 26 of 26 |
| Every interactive element has an accessible name | PASS after adding labels to icon-only controls | PASS |
| Declared touch targets ≥ 44pt | FAIL — login close 38×38, filter chips 35 | PASS |
| Dynamic type not disabled (`allowFontScaling`) | PASS | PASS |
| Sync/auth failures exposed as `accessibilityRole="alert"` | PASS | PASS |

Concrete fixes: `Btn` now carries `accessibilityRole`, `accessibilityLabel={title}` and
`accessibilityState={{disabled}}`; the five navigation tabs carry labels and `selected` state; safety
checklist rows are `checkbox` with `checked`; appointment, priority and assignment cards carry
`button` with a composed label; the mission filter chips expose `selected` and are 44pt; the login
close button is 44×44; `scanButton`, `orgRow`, `priorityRow`, `workCard`, `signupLink` and `backLink`
declare a 44pt minimum.

This is source conformance. It does **not** prove screen-reader speech, reading order, keyboard
navigation, focus containment, contrast as rendered, or behaviour with a large accessibility font.

### Compatibility (items 130, 221 static half)

| Check | Result |
| --- | --- |
| Expo SDK 58 / React Native 0.88.1 / React 19.3.1 agree between `package.json` and the lockfile | PASS |
| EAS profiles: development, internal preview, production | PASS |
| Production profile emits an Android App Bundle and an iOS `Release` build | PASS (was missing; added) |
| New architecture not disabled | PASS |
| Web/PWA bundle exports successfully from the same source | PASS (see `02-`) |

## What remains `DEVICE_REQUIRED`

- Signed Android artifact installed, upgraded in place, launched (item 127).
- Signed iOS artifact installed on a registered device (item 128).
- Real runtime permission prompts: grant, deny, revoke, and the resulting app behaviour (item 129 device half).
- Screen-reader, focus order, keyboard and touch-target usability on device (item 125).
- Measured low-end performance and weak-network behaviour (item 130), and the measured hardware
  minimum/recommended table (item 235).

Each of these needs hardware and, for the signed builds, owner-held signing material. They are recorded
with owner and next step in `07-blocked-dependency-register.md`.
