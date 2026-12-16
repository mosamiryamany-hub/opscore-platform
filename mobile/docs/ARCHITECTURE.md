# OpsCore Mobile — Current Native Architecture

**Source baseline:** main at `dbe27a30a040ef722f343f28ccbd4cd06ec62a05` (mobile source inherited unchanged from `048d5ff`).  
**Package:** `0.1.17`  
**Runtime:** Expo SDK `^58.0.26`, React Native `0.88.1`, React `19.3.1`.

## Product shape

OpsCore Mobile is a native Expo/React Native Android and iOS application, not a WebView wrapper. It uses platform-native secure storage, SQLite/SQLCipher, camera/location APIs and MapLibre, while the backend remains the authority for identity, tenant membership, authorization and persisted business state.

## Integrated backend contract

Native sign-in supports the existing `POST /api/v1/auth/mobile-login` password flow and, when explicitly configured, system-browser OIDC for Google, Apple, Microsoft and GitHub using Authorization Code + PKCE (S256). The native OIDC flow requires the exact `opscore://auth/callback` redirect, stores the short-lived PKCE transaction in SecureStore, and exchanges the code server-side; client secrets and upstream ID/access tokens never enter the app. Both native paths return the OpsCore session token for storage in Expo SecureStore; web sign-in continues to use the HttpOnly session cookie. The historical `mobile/backend-patch/` diff was a reference-only bridge and has been removed because the route is integrated in the backend source. The mobile verification script checks the actual backend route so the contract cannot silently disappear.

## Native client capabilities present in source

- Work orders, field-today missions, appointments and lifecycle transitions.
- Appointment check-in, on-my-way and technician trail events.
- Manual safety checklist acknowledgement and server-bound signoff challenge/assurance.
- Camera evidence capture, chunked upload, server-provided chunk sizing, SHA-256 integrity verification and tenant-scoped evidence records.
- Offline event queue, idempotent replay, Sync Center, retry/backoff and explicit conflict resolution.
- Local SQLite persistence protected with SQLCipher and AES-256-GCM encrypted payload/evidence storage using the native Expo Crypto module; SHA-256 and cryptographic random generation also use Expo Crypto. The persisted `aes-256-gcm:v1` envelope and device-only SecureStore key remain compatible. The Sync Center exposes a non-persistent on-device AES-GCM round-trip and SHA-256 known-vector self-test for physical-device acceptance.
- Sync scope bound to server origin, user and organization; changing server origin while authenticated requires sign-out.
- QR/deep-link server invite and validated server-origin selection, kept separate from the tenant-scoped operational asset QR/barcode scanner.
- User-initiated camera and gallery evidence capture into the same encrypted, chunked, hash-verified upload pipeline.
- Tenant/user-scoped in-app notification inbox with explicit mark-as-read; this does not claim APNs/FCM/Expo push delivery.
- Native camera, foreground location and MapLibre integration.
- Read-only operational QR/barcode scanner that resolves exact tenant-scoped asset identifiers and active inventory part SKUs, returning stock by location without reserving or mutating inventory.

These are source capabilities. A UI route or source check is not by itself a cross-platform runtime certificate.

## Shared security and data rules

- The backend is the source of truth for user, organization, role and tenant access.
- Native apps never embed OAuth client secrets.
- The client cannot assign its own tenant membership or roles.
- Offline work remains pending until server acceptance; 401 and 403 states pause replay without deleting queued evidence.
- Evidence upload uses stable idempotency, chunk hashes and server commitment checks.
- Sensitive local data is encrypted; logging must not expose bearer tokens, evidence content or private coordinates.

## Build and acceptance status at this baseline

- Android candidate APK/AAB artifacts previously observed at SHA `2947c2f` are historical and must not be presented as artifacts for a later main head; rebuild from the final approved main SHA.
- PR #1032 is merged and provides automatic Android candidate builds on main plus an unsigned macOS/Xcode iOS archive workflow. Each run must still pass on the exact final main SHA; an unsigned iOS archive is compile/archive evidence, not a signed distribution build.
- No owner-signed commercial Android package or signed iOS distribution archive is established here.
- Real-device acceptance remains separate for camera, runtime permissions, GPS/background behavior, notifications, device performance, accessibility measurements and install/upgrade.

## Acceptance boundary

The source architecture is integrated, but release acceptance must be tied to one final main SHA and must include Android APK/AAB build and signature evidence, iOS Archive/export evidence, web production deployment, backend migration/rollback acceptance, provider round trips and physical-device evidence. Do not infer production readiness from this document.
