# OpsCore Mobile v0.1.17

Field execution surface for the same OpsCore backend: Today Mission, On My Way, GPS Check-in, safety acknowledgement, online evidence/notes, offline queue and Sync Center.

## Sign-in and device trust

1. Scan the organization QR code or enter the HTTPS server origin.
2. Authenticate with the assigned work email and password. The QR configures the server origin only; it does not contain a credential or bypass account authentication.
3. When device biometrics are enrolled and the OS secure store accepts authentication-protected storage, the session is protected by fingerprint on Android or Face ID/Touch ID on supported Apple devices. If secure biometric storage is unavailable, the app does not advertise biometric unlock and requires password sign-in on the next launch.
4. Returning to the foreground after the app is backgrounded locks the in-memory session and requires biometric unlock. Cancelling the biometric prompt does not delete the protected credential or encrypted offline work.

Generate the organization QR with the existing `toServerInviteLink(origin)` helper in `src/server-config.js`. Only an origin-only HTTPS URL is accepted.

## Backend compatibility

- Mobile source version: **0.1.17**
- Android version code: **10017**
- Declared backend contract target: **0.11.62** (static source checks only; full post-change suite/native device run not completed)
- API authority: the same OpsCore tenant/backend used by the web console.
- Runtime base URL: `EXPO_PUBLIC_API_BASE_URL` must point to the buyer's real HTTPS backend in production; do not ship a localhost or plaintext HTTP production configuration.

## Build handoff\n\nSee [BUILD.md](./BUILD.md) for reproducible buyer-side Android/iOS build instructions, signing boundaries and release acceptance checks.\n\n## Distribution truth boundary

This directory is Expo/React Native source for Android and iOS. It does **not** contain signed APK/AAB/IPA artifacts. Store signing, physical-device validation, store submission and store approval remain buyer-environment responsibilities.

Navigation opens external device map applications. Customer messaging, push notifications and external-provider certification are not claimed as completed until their real environments are connected and verified.
