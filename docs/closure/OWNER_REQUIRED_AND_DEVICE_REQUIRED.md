# Owner-Required and Device-Required Gates

These gates require customer/owner credentials, external-provider access, or physical devices. They must remain visible rather than being converted into repository-only CLOSED claims.

## OWNER_REQUIRED
| Gate | Required input/action |
|---|---|
| Production migration 099 (shipment-to-portal notifications) | After 088–098 checksum reconciliation, authorize the protected `production-migration.yml` run for project `summer-leaf-18448271`, primary branch `br-proud-salad-bcshhdap`, database `opscore_acceptance`; provide the Neon API credential through GitHub Actions secrets and complete rollback/preflight/post-apply SHA-256 and RLS verification. |
| Production release proof | Correctly bind the release proof to the current deployment ID and approved commit; obtain the required exact-deployment behavioural evidence, archive HMAC attestation and same-run Cosign verification. |
| Vercel native Git integration | Grant the Vercel GitHub App repository access to `mosamiryamany-hub/opscore-platform` and reconnect the existing Vercel project. Current Vercel context still reports no linked project/origin connection. |
| Android commercial release | Existing commercial keystore, alias, passwords, and Play Console service account with release permission, entered through protected secret settings. |
| iOS commercial release | Apple Developer team, Distribution certificate, provisioning profile, and App Store Connect API key. |
| Maps and routing | Buyer/provider account, valid licence, credentials, attribution and quota configuration. |
| Telephony/contact center | Buyer/provider account, licence, credentials, webhook configuration and live acceptance. |
| Human translation review | Native-speaker approval of the production locale catalogue. |

## DEVICE_REQUIRED
| Gate | Required physical acceptance |
|---|---|
| 118 — two devices/two tenants sync | Two devices authenticated to distinct organizations; concurrent/offline sync; device and server logs. |
| 119 — network loss mid-send | Interrupt/reconnect a physical device mid-send and verify exactly-once/idempotent outcome with paired logs. |
| 125 — screen reader/keyboard accessibility | TalkBack and VoiceOver focus order and touch-target measurements on Android and iOS devices. |
| 126 — Android signed release | Install an owner-signed commercial APK/AAB, not an ephemeral candidate build. |
| 127 — Android upgrade | Upgrade from a previous valid release on a physical Android device and verify data/session continuity. |
| 128 — iOS signing/device | Install the signed build on a physical iPhone and complete runtime acceptance. |
| 129 — camera/location/storage | Grant/deny/revoke camera, location and media/storage permissions on both platforms. |
| 130 — weak device/network | Measure app responsiveness and sync/retry behaviour on a low-end device under constrained connectivity. |

No credentials, signing keys, or secret values should be pasted into chat.
