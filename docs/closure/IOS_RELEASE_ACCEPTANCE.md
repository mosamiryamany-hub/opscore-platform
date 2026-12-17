# iOS Release Acceptance

Status: **OPEN — OWNER_REQUIRED / DEVICE_REQUIRED**.

The iOS workflow can validate the build/archive configuration on a hosted macOS runner, but this is not equivalent to a signed IPA or an App Store release.

## Remaining owner inputs
- Apple Developer team and Distribution signing identity.
- Valid provisioning profile for the intended bundle identifier.
- App Store Connect API key with appropriate app/release permissions.

## Remaining device and store acceptance
- Produce and verify a signed IPA through the protected release workflow.
- Install on a physical iPhone and test login, session isolation, camera/location/photo permissions, notifications, offline/reconnect sync, and upgrades.
- Complete TestFlight/App Store submission and record the resulting build identifiers.

No signed IPA, TestFlight upload, or App Store publication is claimed.
