# Team 03 — Device test matrix (real hardware)

**Date:** 2026-12-18
**Main SHA:** `1dbfc51e7d29fe8fa39234b999999197894c8ed9`
**Overall result: NOT EXECUTED — every row is DEVICE_REQUIRED or OWNER_REQUIRED.**

## 0. Why nothing here is executed

Measured in the execution sandbox on 2026-12-18:

| Precondition | Measured state |
|---|---|
| Physical Android device (USB/ADB) | absent |
| Android emulator | not runnable — no hardware virtualisation (`/dev/kvm`) in this host |
| Physical iPhone | absent |
| `adb` | not installed |
| `javac` | ABSENT |
| `gradle` | ABSENT |
| `xcodebuild` | ABSENT (Linux host — cannot exist) |
| `pod` | ABSENT |
| `eas` (Expo CLI) | ABSENT |
| `ANDROID_HOME` | unset |
| Signing material in sandbox (`*.jks`, `*.keystore`, `*.p12`, `*.mobileprovision`, `*.p8`) | **0 files** |
| `~/.config/gcloud` (Play service account) | absent |
| `~/.apple` (App Store Connect key) | empty |

Consequence: no artifact can be built in this sandbox and no device run can be performed from it.
Platform builds exist only as GitHub Actions jobs (ubuntu-24.04 for Android, macos-26 for iOS).

## 1. Matrix

Columns: **ID | Area | Android | iOS | Required evidence | Status**

| ID | Area | Android case | iOS case | Required evidence | Status |
|---|---|---|---|---|---|
| DT-01 | Install | Install owner-signed release APK on a physical device | Install signed IPA (Distribution/Ad-Hoc) on a registered device | screen capture + `adb install` log / device UDID | DEVICE_REQUIRED |
| DT-02 | Upgrade | In-place upgrade N-1 → N, data + session preserved | Overwrite install N-1 → N | version codes before/after, preserved state | DEVICE_REQUIRED |
| DT-03 | Login (email/password) | sign-in, sign-out, session restore | same | screen recording | DEVICE_REQUIRED |
| DT-04 | OIDC — Google | consent → callback → mobile exchange | same | provider consent screen + resulting session | OWNER_REQUIRED (live IdP client credentials) |
| DT-05 | OIDC — Apple | n/a on Android web flow | Sign in with Apple native flow | Apple provider config + session | OWNER_REQUIRED |
| DT-06 | OIDC — Microsoft | consent → callback | same | tenant app registration | OWNER_REQUIRED |
| DT-07 | OIDC — GitHub | consent → callback | same | OAuth app config | OWNER_REQUIRED |
| DT-08 | Camera | capture work-order evidence photo | same | real photo + upload result | DEVICE_REQUIRED |
| DT-09 | QR / barcode | scan server QR, asset and material barcodes | same | decoded payload + server record | DEVICE_REQUIRED |
| DT-10 | Gallery evidence | pick from gallery, attach, upload | same | attachment row + object key | DEVICE_REQUIRED |
| DT-11 | Location permission | grant → capture → deny → re-grant | same | permission dialog capture + coordinates | DEVICE_REQUIRED |
| DT-12 | Offline sync | airplane mode, queue writes, restore network, sync | same | queue depth before/after, server rows | DEVICE_REQUIRED |
| DT-13 | Conflict resolution | concurrent edit conflict → deterministic winner | same | conflict record + resolved state | DEVICE_REQUIRED |
| DT-14 | Push notifications | receive, open, deep-link into record | same (APNs) | notification payload + navigation | OWNER_REQUIRED (FCM/APNs keys) |
| DT-15 | Deep links | cold + warm start into a record | universal link | route log | DEVICE_REQUIRED |
| DT-16 | Two devices / two tenants | device A org 1, device B org 2, cross-read denied | same | both screens + denial | DEVICE_REQUIRED (ledger 118) |
| DT-17 | Accessibility | TalkBack traversal, focus order, 48dp targets | VoiceOver traversal | recordings + measured bounds | DEVICE_REQUIRED (ledger 125) |
| DT-18 | Low-end performance | mid/low-tier device, throttled network | oldest supported iPhone | frame times, memory, sync recovery | DEVICE_REQUIRED (ledger 130) |
| DT-19 | Network loss mid-send | interrupt an upload, replay | same | no duplicate rows after replay | DEVICE_REQUIRED (ledger 119) |
| DT-20 | Store internal testing | Play Internal Testing track install | TestFlight install | store console capture | OWNER_REQUIRED |

## 2. Mapping to ledger items still not CLOSED in the mobile scope

| Ledger item | Evidence that exists | What is still missing |
|---|---|---|
| 118 two devices / two tenants | scope-isolation unit tests pass on main | two physical devices, two identities, two organisations |
| 119 network loss mid-send | 5 idempotent replay tests pass | instrumented device interruption + restore |
| 125 keyboard / screen readers | semantics + minimum-dimension assertions | TalkBack/VoiceOver sessions + rendered measurement of the 26 elements |
| 126 Android signed release | ephemeral test-certificate build in CI (explicitly labelled "not a commercial artifact") | owner keystore + certificate pin |
| 127 Android install / upgrade | preview APK build artifact | install + in-place upgrade on device |
| 128 iOS signing | unsigned archive validation green on main | Apple Distribution certificate, profile, registered device |
| 129 runtime permissions | manifest/source policy checks pass | grant/deny/revoke/re-grant observed on device |
| 130 low-end / weak network | offline queue + retry/backoff tests pass | measured device performance |

This table restates `mobile/docs/FINAL_DEVICE_ACCEPTANCE_20261214.md` and was re-measured against `1dbfc51e` on 2026-12-18; nothing in it has been promoted.
