# OpsCore Unified Platform Architecture

**Reference:** `main@2947c2fcefd222c966e23ebada4ba2846a713f0f`  
**Status:** architecture baseline; implementation qualification in progress.

## Product rule

**One Platform — One Identity — One Data Plane — One Authorization Model — Multiple Native Experiences.**

The backend is the authority for tenant membership, user identity, work objects, permissions, workflow transitions, audit/evidence and persisted business state. Web and native clients are separate experience layers and must not invent their own authorization or business truth.

## Logical architecture

1. **Experience layer**
   - Web operations console and customer portal in `backend/web/`.
   - Expo Android/iOS native client in `mobile/`, with native camera, location, secure storage, SQLite/SQLCipher, QR and MapLibre integrations.
2. **API and application layer**
   - Backend routes, domain services, MCP endpoint and integration adapters in `backend/src/`.
   - OpenAPI/source-derived route inventory in `backend/docs/openapi.json` and `backend/docs/API_INVENTORY.json`.
3. **Identity and authorization layer**
   - Web HttpOnly `__opscore_session` cookie.
   - Native `POST /api/v1/auth/mobile-login` with token material stored in Expo SecureStore.
   - Signed tenant context, role/scope checks, tenant-scoped service methods and PostgreSQL RLS.
   - OAuth/OIDC Authorization Code + PKCE is the required external-provider pattern; client secrets must never be embedded in native apps.
4. **Data plane**
   - PostgreSQL 18/PostGIS for hosted spatial and multi-tenant runtime.
   - SQLite for supported local/self-hosted/mobile-side persistence where defined.
   - Versioned migrations and explicit PostgreSQL/SQLite parity contracts.
   - Durable domain events, idempotency, audit, evidence and outbox/retry state.
5. **Integration plane**
   - Provider adapters for identity, maps/routing, email/SMS/WhatsApp/SIP, payments, object storage, KMS/HSM, telemetry and buyer systems.
   - Each adapter exposes readiness and evidence; configuration is not equivalent to successful connection.
6. **Operations plane**
   - GitHub Actions CI, security, migration, mobile and DR workflows.
   - Vercel web deployment.
   - External Manus workspaces/agents only when exact account/project linkage and round-trip evidence are available.

## Shared contracts

- Tenant and actor identity are server-derived; clients cannot self-assign tenant membership or roles.
- Every tenant-owned read/write is scoped and authorization-checked server-side.
- All mutation paths use idempotency and auditable state transitions where required.
- API schemas, event contracts, timestamps, identifiers and error semantics are versioned.
- Offline clients retain pending/rejected/retryable states and never show unsynced work as accepted.
- GIS coordinates and sensitive evidence are tenant-scoped and privacy-aware.
- AI tools are permission-bounded; recommendations are not silently executed mutations.
- Observed, inferred, simulated and forecast data remain explicitly distinguished.

## Platform parity policy

Parity means the same business contract and server-side authority, not identical UI. Web may expose executive/administrative workspaces; Android/iOS may expose field-first workflows and native hardware. A capability may be marked not applicable only with a documented rationale, never by omission.

## Security boundaries

- OIDC providers require owner-supplied credentials and provider-side redirect/PKCE registration.
- Native builds contain no OAuth client secrets.
- Service-to-service credentials remain server-side and scoped.
- RLS and signed tenant context are independently tested; UI hiding is not authorization.
- Recording, background location, physical control and consequential AI actions require explicit policy and consent/approval.

## Release architecture

A release candidate is a single `main` SHA. Web deployment, Android APK/AAB, iOS Archive, manifests, test certificates and checksums must all reference that SHA. A deployment from an older SHA is not the same release. A CI ephemeral certificate is not an owner-controlled production signing identity.

## Preserved architecture source

The separate target blueprint `THREE_ENTERPRISE_CONTROL_SYSTEMS.md` preserves the detailed three-system contracts for Contact Center, Operational Digital Twin and GIS/Field Operations, including adapter readiness states, provider acceptance, freshness/provenance, routing, geofence and offline acceptance. It is explicitly a target architecture, not production certification.

## Known architecture gaps at baseline

- Production Vercel deployment is nine commits behind current main and no deployment record was found for the exact current main SHA.
- Android workflow produced ephemeral test-signed release variants; the commercial-release job was skipped.
- No iOS Archive artifact was established on the exact main SHA.
- Eight mobile acceptance items remain blocked on real-device or owner-controlled signing evidence.
- Provider-level live acceptance (identity, maps, communications, payment, storage/KMS and Manus) must be proved per adapter.
