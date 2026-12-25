> **Current OpsCore policy (2026-12-25):** interactive sign-in is email + password only. OTP login and all external identity-provider sign-in (Google, Apple, Microsoft, GitHub, Facebook, OAuth/OIDC/SSO) are disabled by the active authentication gate. This document is retained as historical/deferred implementation reference, not an instruction to enable those methods. Resend remains available as an independent email-notification adapter and is not used for login codes.

# OpsCore Mobile Native UX and Authentication

## Release candidate

- App version: 0.1.17
- Android versionCode: 10017
- Package / bundle: com.opscore.mobile
- Expo SDK: 58
- Android and iOS source: one Expo / React Native application

This change set is a source-level release candidate. It is not a signed production APK/AAB or IPA.

## Sign-in flow

1. The operator scans an organization QR code or types an HTTPS server origin.
2. The QR must encode an OpsCore server invite using `opscore://server/<percent-encoded-https-origin>`. QR scan only configures the server; it never authenticates a person.
3. The operator may authenticate with work email and password through the existing mobile-login endpoint. When `OIDC_MOBILE_REDIRECT_URI=opscore://auth/callback` is configured on the server and registered with Keycloak, Google, Apple, Microsoft and GitHub options appear and use system-browser Authorization Code + PKCE (S256). The app validates callback state and sends the code, verifier and nonce to the server for confidential-client exchange. If the server returns more than one authorized organization, the user selects one explicitly.
4. On devices with enrolled biometrics, the access token is stored with OS-enforced authentication protection using Expo SecureStore. Android uses its available device biometric authentication; Apple devices use Face ID or Touch ID when supported.
5. On app background, the in-memory token is dropped. The next foreground session must unlock the protected credential through the OS before any authenticated requests or sync replay can resume.
6. If biometric authentication is cancelled, the app stays locked. Cancellation is not treated as token corruption. If the device biometric set invalidates the secure key, the operator must authenticate again with email/password.

Password-only fallback is allowed only as a foreground app session when the OS cannot protect the credential; in that case the token is not persisted as a usable biometric session and the next app launch requires email/password.

### Server-side OIDC prerequisites

The provider buttons are intentionally hidden unless the server advertises native OIDC as enabled. Before real sign-in testing, configure `AUTH_MODE=oidc`, `OIDC_ISSUER`, `OIDC_AUDIENCE`, `OIDC_CLIENT_SECRET`, `OIDC_STATE_SECRET`, and the exact `OIDC_MOBILE_REDIRECT_URI=opscore://auth/callback` on the server. Register that redirect URI with the Keycloak client and configure the Google, Apple, Microsoft and GitHub identity-provider aliases. The client secret stays server-side and is never embedded in the mobile app.

Existing identities must already be linked by issuer/subject, or the owner must explicitly enable the server's verified-email auto-link policy. That policy is off by default; do not enable it merely to make the buttons appear.


## Native permission posture

- Camera permission is requested only when the user opens either the server-enrollment QR scanner or the operational asset/material scanner.
- Camera recording/audio permissions are not requested.
- Existing foreground location permission remains separate.
- Android cleartext traffic remains disabled and OS backup remains disabled.
- Face ID usage text is configured for iOS.
- No custom biometric, camera or QR authentication backend is introduced.

## Native surfaces

The Command dashboard, Mission workspace and Sync Center share the web system's dark navy / cyan / violet / green visual language. The mobile command surface intentionally displays only authenticated field-operations APIs currently wired to this app:
- Daily mission counts and completion progress
- Current assigned work, priority attention and appointment detail
- Encrypted offline queue, failed events, server conflicts and account-scope gates
- Read-only operational asset/material QR and barcode lookup with exact tenant-scoped IDs/SKUs and stock by location

The web control-plane / digital-twin / contact-center admin rooms are not falsely represented as mobile features where there is no mobile API contract and role-scoped data source.

## Verification and remaining acceptance

The PR workflows must resolve and lock exact Expo SDK 58 dependency versions, run all source and security tests, export Android and iOS bundles, run Expo Doctor, prebuild and build the Android candidate artifacts.

Still required after CI:
- Install and test on physical Android with fingerprint enrolled, cancellation, lockout and biometric enrollment change.
- Test iOS Face ID and Touch ID on physical supported devices using a development or distribution build.
- Verify real QR invitations generated by the organization server on production-like HTTPS.
- Complete buyer-owned signing and artifact provenance before calling anything a commercial release.
- Obtain store packaging, screenshots/accessibility review and Play Store / App Store release approval.

Do not label this source candidate as production ready until these gates have evidence.
