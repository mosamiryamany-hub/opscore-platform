# iOS Release Acceptance

Status: **OWNER_REQUIRED / DEVICE_REQUIRED**. No signed IPA exists.

## Measured absence

| Input | Measurement |
|---|---|
| Apple Distribution certificate / provisioning profile | **absent** (`~/.apple` empty) |
| App Store Connect API key | **absent** |
| macOS/Xcode toolchain for archive + export | **absent** — this environment is Linux; `xcodebuild` cannot run |

## Consequence

- Archive and IPA export require macOS with Xcode plus a Distribution certificate and provisioning profile issued to the owner's Apple Developer team.
- TestFlight upload requires an App Store Connect API key or app-specific password.
- Real iPhone verification (login, permissions, camera, location, notifications, sync) requires a physical device.

No archive, IPA, signature or TestFlight build is claimed. The existing `mobile-ios-archive-validation` workflow can only validate configuration on a hosted macOS runner; it is not a signed artefact.
