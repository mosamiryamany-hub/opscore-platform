# Webhook DLQ operations

Scope: operator replay of dead-lettered webhook deliveries, alert thresholds, and
idempotent re-delivery. Migration `077_webhook_retry_dlq.sql` supplies the retry
state, the claim lock, and the dead-letter indexes; nothing here mutates schema.

## Replay contract (`backend/src/webhook-dlq-replay.js`)

- Caller must hold `owner` or `admin`. A disabled actor is refused.
- Replay is scoped to one `organization_id`; a foreign id fails as
  `WEBHOOK_DLQ_TENANT_MISMATCH` before any write.
- Only rows with `dead_lettered_at IS NOT NULL` are eligible. Live rows are
  untouched, so an operator cannot race the worker.
- The update re-asserts `dead_lettered_at IS NOT NULL` and must affect exactly one
  row; a lost update raises `WEBHOOK_DLQ_REPLAY_NOT_APPLIED` instead of reporting
  a false success.
- Every successful replay inserts one `public.audit_log` row with the
  actor, role, prior status and prior attempt count.

## Alerts (`backend/scripts/webhook-dlq-alerts.js`)

Pure evaluation over supplied counters, exit code `0/2/3` (`ok/warn/critical`),
`4` for invalid input. Defaults: failure rate warn 10% / critical 25% after 20
samples, DLQ backlog warn 25 / critical 100, expired leases warn 1 / critical 10.

## Idempotency

`sha256(JSON.stringify([organization_id, delivery_id]))` is the stable key. Receivers must
dedupe on it; the same delivery replayed twice then produces a single effect.

## What this does not claim

Passing tests here is unit-level evidence. It is not production behavioural
certification, not a live external delivery test against a buyer endpoint, and it
does not change `productionIsolationCertification`.

## CodeQL classification

`hashToken` stores only opaque CSPRNG tokens generated from 32 random bytes (API keys concatenate two such tokens); human passwords continue through the scrypt password functions. The narrow CodeQL annotation at that helper documents this high-entropy token use and does not suppress other hash operations. Operator-supplied webhook endpoint secrets are stored with a purpose-separated HMAC-SHA256 fingerprint keyed by the existing webhook encryption key, avoiding an unkeyed verifier for potentially lower-entropy input. The replay audit digest remains SHA-256 over the previous digest and canonical event fields for compatibility with existing `audit_log` verification; it is not a password verifier. The former API-key-to-audit-hash dataflow was removed from the HTTP health/replay routes by resolving a session-only principal through `signedSessionCtx`, which never calls `authenticateApiKey`. Regression tests assert token entropy/format, generated-token uniqueness, exact audit-chain digest calculation, and the session-only DLQ authentication boundary. The repository-wide CodeQL query suite remains enabled; no query or path exclusion is introduced.


### Replay authentication boundary

The HTTP replay and health routes resolve a session-only principal through `signedSessionCtx`, which calls `store.session(raw)` and never calls `authenticateApiKey`. API-key credentials are therefore excluded from these endpoints before authorization and audit processing. The route still enforces owner/admin role, requires a PostgreSQL session, and performs DB work through `withSignedTenantClient`. The audit digest remains SHA-256 over the canonical immutable audit event and previous chain digest, preserving compatibility with existing `audit_log` verification.
