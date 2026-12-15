# OpsCore Mobile — Current Native Architecture

**Source baseline:** main at `dbe27a30a040ef722f343f28ccbd4cd06ec62a05` (mobile source inherited unchanged from `048d5ff`).  
**Package:** `0.1.17`  
**Runtime:** Expo SDK `^58.0.26`, React Native `0.88.1`, React `19.3.1`.

## Product shape

OpsCore Mobile is a native Expo/React Native Android and iOS application, not a WebView wrapper. It uses platform-native secure storage, SQLite/SQLCipher, camera/location APIs and MapLibre, while the backend remains the authority for identity, tenant membership, authorization and persisted business state.

## Integrated backend contract

Native sign-in uses `POST /api/v1/auth/mobile-login` in `backend/src/server.js`. The endpoint returns the server-created session token for storage in Expo SecureStore; web sign-in continues to use the HttpOnly session cookie. The historical `mobile/backend-patch/` diff was a reference-only bridge and has been removed because the route is integrated in the backend source. The mobile verification script checks the actual backend route so the contract cannot silently disappear.

## Native client capabilities present in source

- Work orders, field-today missions, appointments and lifecycle transitions.
- Appointment check-in, on-my-way and technician trail events.
- Manual safety checklist acknowledgement and server-bound signoff challenge/assurance.
- Camera evidence capture, chunked upload, server-provided chunk sizing, SHA-256 integrity verification and tenant-scoped evidence records.
- Offline event queue, idempotent replay, Sync Center, retry/backoff and explicit conflict resolution.
- Local SQLite persistence protected with SQLCipher and AES-GCM encrypted payload/evidence storage.
- Sync scope bound to server origin, user and organization; changing server origin while authenticated requires sign-out.
- QR/deep-link server invite and validated server-origin selection.
- Native camera, foreground location and MapLibre integration.
- In-app notification inbox backed by the authenticated `GET /api/v1/notifications` and explicit `POST /api/v1/notifications/:id/read` contracts; records are scoped server-side to the signed-in user and organization.

These are source capabilities. A UI route or source check is not by itself a cross-platform runtime certificate.

## Shared security and data rules

- The backend is the source of truth for user, organization, role and tenant access.
- Native apps never embed OAuth client secrets.
- The client cannot assign its own tenant membership or roles.
- Offline work remains pending until server acceptance; 401 and 403 states pause replay without deleting queued evidence.
- Evidence upload uses stable idempotency, chunk hashes and server commitment checks.
- Sensitive local data is encrypted; logging must not expose bearer tokens, evidence content or private coordinates.

## Build and acceptance status at this baseline

- Android candidate APK/AAB artifacts previously observed were built from parent SHA `2947c2f`, not current main `dbe27a30`; they are not current-main release artifacts.
- PR #1032 adds automatic Android candidate builds on main and an unsigned macOS/Xcode iOS archive workflow. Until that PR is merged and its main-push workflows pass, neither is a current-main certificate.
- No owner-signed commercial Android package or signed iOS distribution archive is established here.
- Real-device acceptance remains separate for camera, runtime permissions, GPS/background behavior, notifications, device performance, accessibility measurements and install/upgrade.

## Acceptance boundary

The source architecture is integrated, but release acceptance must be tied to one final main SHA and must include Android APK/AAB build and signature evidence, iOS Archive/export evidence, web production deployment, backend migration/rollback acceptance, provider round trips and physical-device evidence. Do not infer production readiness from this document.

## Notification boundary

The native inbox displays persisted in-app notification records returned for the current signed-in user and organization. Mark-as-read uses the backend's write-scoped, user/organization-bound mutation. This surface does not register Expo push tokens or claim APNs/FCM/Expo push delivery; push delivery and email/SMS/WhatsApp provider acceptance remain separate external integration work.
