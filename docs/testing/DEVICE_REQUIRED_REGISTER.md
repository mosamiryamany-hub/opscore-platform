**Bound main SHA:** `135c17b3f89dacc723c9db0a6880647e1dd86fd3`

# OpsCore Device-Required Register

**Baseline:** `main@2947c2fcefd222c966e23ebada4ba2846a713f0f`  
**Current ledger count:** 8 BLOCKED items.  
**Rule:** source/CI/emulator evidence is supporting evidence only; it cannot be substituted for required real-device evidence.

| Ledger ID | Device-required acceptance | Available evidence | Remaining proof | Required owner input |
|---|---|---|---|---|
| 118 | Two physical devices, two tenants, cross-device sync | Tenant isolation and server-side sync contracts pass in CI. | Real end-to-end sync with two physical devices, two identities and two organizations. | Two devices and two test tenants/accounts. |
| 119 | Network loss during mobile send | Idempotent resend/replay source tests and PostgreSQL HTTP acceptance exist. | Interrupt an actual device send, restore network, verify one persisted event and correct UI state. | Android/iPhone test device and controlled network. |
| 125 | Keyboard, TalkBack and VoiceOver | Static audit classified 26 interactive elements; 16 PASS, 0 FAIL, 6 DEVICE_REQUIRED in prior retained evidence. | Actual TalkBack/VoiceOver sessions, focus order and rendered touch dimensions on devices. | Android device and iPhone/iPad; screen-reader sessions. |
| 126 | Commercial Android signing | Main run 49255656499 built release variants with one-run ephemeral test certificate; not commercial. | Owner keystore, production certificate fingerprint, signed APK/AAB and verification. | Owner-controlled keystore/password outside chat and release approval. |
| 127 | Android install/upgrade | Preview APK artifact exists. | Install N-1 then upgrade to N on a physical Android device; validate data retention, auth and rollback behavior. | Physical Android device and signed release artifacts. |
| 128 | iOS signing and install | iOS source/config contracts exist; no exact-main archive established. | macOS/Xcode Archive, provisioning, owner signing, install and launch on registered device. | Apple Developer account, certificate/profile and physical iPhone/iPad. |
| 129 | Runtime camera/location/photo permissions | Manifest/source permission checks exist; no background location or unneeded storage permissions are declared. | Grant, deny, revoke and re-grant runtime permissions and verify behavior on real devices. | Android and iOS devices. |
| 130 | Low-end device / weak-network performance | Offline queue, retry/backoff and source isolation tests exist. | Measured frame time, memory, battery/network behavior on supported low-end hardware with throttled network. | Representative low-end Android and iPhone devices; network shaping. |

## Do not misclassify as DEVICE_REQUIRED

The following are CI/cloud-capable and must not be skipped under the device exception: iOS source build/archive validation where signing allows, API contracts, unit/integration tests, web E2E, static accessibility checks, dependency/SBOM/security gates, database migration dry-run, RLS tests, backup/restore automation, reproducible builds and artifact hashing.

## Evidence protocol

For each device session record device model, OS/build, app version, source SHA, artifact SHA-256, test ID, tester, timestamp, network conditions, screenshots/logs, expected/actual result and cleanup. No device result may be inferred from a simulator or a Vercel Linux desktop without the required device capability.
