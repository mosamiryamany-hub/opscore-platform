# OpsCore Enterprise — M-1 Mobile Device Acceptance

**Status:** execution protocol only. No physical-device result is implied by this document.

## Release identity

Every Android and iOS acceptance session must record:

- Exact main commit SHA used to build the app.
- Android APK SHA-256 and signing-certificate fingerprint, or iOS archive/IPA SHA-256 and signing identity.
- Device manufacturer/model, OS version/build, app version, install source and test timestamp (UTC).
- Backend environment and deployment commit; do not include credentials, tokens, cookies, private keys or raw personal data.
- Test case result, server request/correlation ID, and sanitized screenshot/video or log evidence where appropriate.

Android and iOS artifacts must be built from the same main SHA. A CI candidate, unsigned iOS archive, or test-signed APK is not a store-ready release.

## Android physical-device cases

- [ ] Install the exact-head APK on a physical Android device; record package ID, version, SHA-256 and signing fingerprint.
- [ ] Sign in with Google, Apple, Microsoft and GitHub using the configured Preview Keycloak realm and a pre-provisioned, linked account. Verify cancellation, invalid state, expired code, wrong redirect, unverified email and network loss fail closed.
- [ ] Verify multi-organization accounts require an explicit organization choice and never gain a new role or membership through sign-in.
- [ ] Open Sync Center and run **Test device encryption**. Require AES-256-GCM round-trip and SHA-256 known-vector success.
- [ ] With existing encrypted offline records present, restart the app and verify they remain readable and are not replayed under a different account or server.
- [ ] Deny camera permission, verify a clear recovery path, then grant it and capture work-order evidence.
- [ ] Select a photo from the gallery; verify it enters the encrypted local evidence queue and reaches server committed only after SHA-256 verification.
- [ ] Scan a known asset QR, a known asset barcode, and a material SKU barcode. Verify exact tenant-scoped results and stock-by-location values.
- [ ] Scan an unknown code, duplicate code, cross-tenant code, server-setup QR and invitation/deep-link payload. Require not-found, ambiguous or invalid outcomes; never create, reserve or mutate a record.
- [ ] Disable network during evidence upload and field actions; verify queue preservation, app restart recovery, safe retry and no duplicate server mutation after reconnection.
- [ ] Open Notifications, verify only the signed-in account's organization records appear, mark one read, refresh and verify the persisted read status.
- [ ] Deny foreground location permission; verify check-in/tracking is blocked safely. Grant permission and validate foreground check-in and trail timestamps/accuracy.
- [ ] Exercise weak network and low-memory/low-storage conditions; record latency, crashes, upload retries and battery/thermal impact.

## iOS physical-device cases

Repeat the same functional cases on a signed iPhone/iPad build. In addition:

- [ ] Validate the exact opscore://auth/callback URL type on a physical device for all four identity providers.
- [ ] Verify camera/gallery permission prompts and denial recovery on iOS.
- [ ] Confirm SecureStore key continuity across app restarts and the supported upgrade path from the previous installed app build.
- [ ] Verify the signed archive installs and launches with the intended bundle identifier and provisioning profile.

## Acceptance rules

- No provider is accepted because its button appears; require a full browser-to-app callback and authenticated OpsCore session.
- No image is accepted because it appears in the picker; require encrypted queue persistence, server acknowledgement and matching SHA-256.
- No scan is accepted because the camera detects a barcode; require exact server lookup in the active tenant.
- No offline capability is accepted from a unit test alone; require airplane-mode/reconnect and process-restart evidence.
- No push-delivery claim is made by the in-app notification inbox. APNs/FCM/Expo push remains a separate provider-configured test.
- A failed, skipped, cancelled or unexecuted case remains open. Do not infer a pass from build or CI success.

## Evidence bundle

Store sanitized evidence under a unique release/device run directory and include a manifest with case ID, result, timestamps, artifact hashes, device details, backend correlation IDs and reviewer. Do not store credentials, provider tokens, full notification bodies containing personal data, or unredacted location histories.
