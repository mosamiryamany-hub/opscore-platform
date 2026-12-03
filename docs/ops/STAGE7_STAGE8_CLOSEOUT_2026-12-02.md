# OpsCore — Stage 7/8 Closeout Ledger

**Date:** 2026-12-02 20:31 +02:00  
**Repository:** `mosamiryamany-hub/opscore-platform`  
**Base SHA:** `cac6b6e2d212e706efcd34d807e167fa96479989`  
**Working branch:** `opscore/stage7-stage8-20261202`  
**Production/main modified:** No  
**Execution rule:** A row is `CLOSED` only when this checkout contains the implementation and a repeatable test/evidence path. Physical-device, signing, production, and external-provider evidence is not inferred from source code.

## Stage 7 — Mobile, PWA, and offline operation

| Item | Status | Evidence / reason |
|---|---|---|
| #113 Unified mobile versions | CLOSED | `mobile/package.json`, `mobile/app.json`, `mobile/src/api.js`; `mobile_version_consistency.test.js` and `mobile/scripts/verify-mobile.js` pass. |
| #114 QR server setup with validation | CLOSED | `mobile/App.js` accepts `opscore://server/...` initial URLs and runtime deep links, routes them through strict origin-only HTTPS validation, and persists only the normalized origin. Parser and verifier tests pass. |
| #115 SecureStore protection for Base URL | CLOSED | Login UI and startup load/save the validated server origin through `expo-secure-store`; credentials, paths, queries, fragments, and non-HTTPS URLs are rejected. |
| #116 Offline Queue replay conflicts | CLOSED | Durable queue state, conflict metadata, explicit conflict actions, and scope gates are covered by the merged PR #550 tests. |
| #117 Idempotency on resend | CLOSED | Stable client event IDs, server idempotency contracts, and duplicate-delivery tests pass. |
| #118 Two-device/two-tenant synchronization | OPEN | No disposable two-device or two-tenant live acceptance environment was available. |
| #119 Network interruption during send | PARTIAL | Chunk/retry and failure-state tests pass; no physical network-interruption run was captured. |
| #120 Session expiry with queued work | CLOSED | PR #550 integrated into this branch; 401 and 403 are separate durable gates, replay is held, and evidence is preserved. Tests pass. |
| #121 Encrypted local sensitive storage | CLOSED | SQLCipher fail-closed contract, SecureStore keying, AES-GCM payload/evidence encryption, and migration assertions pass. |
| #122 Offline write boundary product decision | CLOSED | `docs/architecture/PWA_OFFLINE_CONTRACT.md` records the decision: browser PWA is public read-only offline shell; native mobile owns scoped encrypted offline mutations/evidence and pauses on 401/403. |
| #123 PWA Service Worker invalidation | CLOSED | Versioned cache `opscore-static-v2`, activation cleanup, allowlist, and offline-shell tests pass. |
| #124 PWA cache tenant isolation | CLOSED | Private APIs and non-allowlisted application data are network-only; cache policy tests pass. |
| #125 Keyboard and screen-reader accessibility | PARTIAL | Static/application checks exist, but no real keyboard and assistive-technology run was recorded. |
| #126 Signed Android release artifact | BLOCKED | PR #606 is still draft; no owner-approved signing secret or signed artifact for this branch SHA exists. |
| #127 Physical Android install/upgrade | BLOCKED | No connected physical Android device or signed artifact evidence. |
| #128 iOS signing/device plan | BLOCKED | No iOS signing environment or physical-device evidence available in this execution. |
| #129 Camera/location/storage permissions | PARTIAL | Manifest/privacy declarations and source checks exist; device grant/deny evidence is missing. |
| #130 Weak devices/slow networks | OPEN | No device/performance run captured. |
| #131 App/server version parity | CLOSED | Mobile verifier and backend contract version tests pass. |

## Stage 8 — Object storage and attachments

| Item | Status | Evidence / reason |
|---|---|---|
| #132 Local Storage vs S3 decision | CLOSED | Current decision is durable PostgreSQL blob storage for the Vercel/serverless path; the decision is implemented in migration `070_evidence_upload_postgres_blob_storage.sql`. |
| #133 RustFS evaluation | OPEN | No RustFS environment or repeatable evaluation evidence was available. |
| #134 Tenant bucket isolation | PARTIAL | Tenant-scoped attachment/evidence records and RLS contracts exist; no S3/RustFS bucket-policy evidence exists because the active provider is PostgreSQL. |
| #135 Encryption in transit/at rest | PARTIAL | HTTPS and encrypted local/device paths are covered; provider-level production encryption evidence is not available in this branch. |
| #136 Signed URL expiry/validation | OPEN | No implemented, tested signed-URL contract was found for the active PostgreSQL attachment path. |
| #137 Multipart upload resume | CLOSED | Evidence initiation idempotency, crash-orphan recovery, chunk sizing, byte-accurate SHA-256, and reassembly tests pass. |
| #138 Deletion, retention, Legal Hold | OPEN | No complete retention/Legal Hold policy and executable acceptance evidence found. |
| #139 PostgreSQL metadata/file reconciliation | PARTIAL | Upload metadata, byte counts, hashes, and committed attachment linkage exist; no independent production reconciliation run was captured. |
| #140 Missing file/bucket restoration | PARTIAL | Self-hosted attachment restore gates exist; no live provider restoration run for this branch was captured. |
| #141 Attachments included in backups | PARTIAL | Self-hosted attachment backup/restore contracts exist; off-host S3 backup remains in open PR #585 and is not merged here. |
| #142 Local-to-S3 migration | OPEN | No migration implementation or verified migration run was found for the active PostgreSQL provider. |
| #143 Malware scan and size/type limits | PARTIAL | Upload validation and limits exist in the server contract; no malware-scanner integration evidence was captured. |

## Executed verification

Commands executed from this branch:

```text
npm run verify --prefix mobile
node --test mobile/scripts/sync-access-policy.test.mjs mobile/scripts/evidence-chunks.test.mjs backend/test/mobile_version_consistency.test.js backend/test/mobile-verification-gate.test.js backend/test/service-worker-cache-policy.test.js
node --test backend/test/mobile-field-checkin.test.js backend/test/mobile-verification-gate.test.js backend/test/mobile_version_consistency.test.js backend/test/service-worker-cache-policy.test.js backend/test/evidence_upload_resilience_20260919.test.js backend/test/tenant-isolation-matrix.test.js backend/test/webhook-idempotent-delivery.test.js
node --test mobile/scripts/server-config.test.js mobile/scripts/sync-access-policy.test.mjs mobile/scripts/evidence-chunks.test.mjs
```

Results:

- Mobile/offline/PWA suite: **17 passed, 0 failed**.
- Backend-related suite: **18 passed, 0 failed, 1 skipped**.
- Server configuration/offline helper suite: **13 passed, 0 failed**.
- The skipped test is the tenant-isolation live matrix because no disposable engine URL was available; it reports `UNVERIFIED`, not `PASS`.
- Expo web export was attempted but interrupted after it produced no progress; it is not counted as a passing build artifact.
- No production deployment, database mutation, bucket mutation, signing operation, or physical-device claim was made.

## External dependencies and blockers

- PR #550 was integrated into this independent branch because it directly closes the session-expiry/offline-replay gap and its checks pass here.
- PR #606 remains draft and explicitly lacks an owner-approved signing configuration, signed artifact, and device evidence.
- PR #585 remains open; its off-host S3 path was not merged or represented as completed here.
- A real-device lab, signing credentials supplied through CI secrets, a disposable multi-tenant acceptance environment, and an owner-approved offline-write policy are required to close the remaining rows.
