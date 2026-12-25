# PostgreSQL webhook retry worker and DLQ

This worker is an opt-in PostgreSQL service. It is separate from the legacy SQLite operational worker.

## Prerequisites

1. Apply PostgreSQL migration `077_webhook_retry_dlq.sql` through the normal migration runner.
2. Provision the tenant-context HMAC key through the approved database key-provisioning procedure. The `kid` and 32-byte secret must match the worker's signing configuration and an enabled row in `opscore_security.context_hmac_keys`.
3. Set the same `OPSC_WEBHOOK_ENCRYPTION_KEY` in the API and worker environments. Existing webhook endpoint ciphertext cannot be decrypted with a different key.
4. Set exactly one tenant ID per worker service. Do not run a global cross-tenant worker.

Never commit these values or paste them into issue/PR text.

## Self-hosted Compose

Add the following secret/configuration values to the protected `.env.self-hosted` file:

- `OPSC_WEBHOOK_WORKER_ORGANIZATION_ID`: exact organization ID this worker is assigned to.
- `OPSC_WEBHOOK_ENCRYPTION_KEY`: same master key used by the API to encrypt webhook endpoint secrets.
- Either `OPSC_TENANT_CONTEXT_KEY_JSON` containing the configured `key_id` and 64-hex-character `secret_hex`, or both `OPSC_TENANT_CONTEXT_HMAC_KEY` and `OPSC_TENANT_CONTEXT_KEY_ID`.

Then start the opt-in worker profile:

```sh
docker compose --env-file .env.self-hosted -f docker-compose.self-hosted.yml --profile webhooks up --build -d webhook-worker
```

The service connects as `opscore_worker` over verified TLS. Migration 077 grants that role column-scoped SELECT on webhook endpoints and column-scoped SELECT/UPDATE on webhook deliveries, plus the signed RLS helpers. It does not grant table-level INSERT, DELETE, BYPASSRLS, or DDL.

## Delivery policy

- 2xx: delivered.
- 408, 425, 429, and 5xx: retry with capped exponential backoff and jitter.
- Other 4xx, invalid payload, inactive/missing endpoint, invalid URL, and undecryptable endpoint secret: dead-letter.
- Attempts are bounded by `OPSC_WEBHOOK_MAX_ATTEMPTS` (default 8, maximum 20).
- Claims use `FOR UPDATE SKIP LOCKED` and a bounded lease; expired leases can be reclaimed safely.
- The delivery ID remains stable across attempts in `x-opscore-delivery`.

Delivery is **at-least-once**, not exactly-once. Receiver integrations must deduplicate by delivery ID because a worker can lose its lease after the remote endpoint accepted a request but before the database recorded success.

## DLQ limitation

The database records terminal rows with `status='dead_letter'` and `dead_lettered_at`. This PR does not add a replay endpoint or UI. Do not replay by manually changing database rows; an authenticated, audited replay operation is a separate required feature.

## Operating boundaries

The worker processes only `OPSC_WEBHOOK_WORKER_ORGANIZATION_ID`. Run one service per tenant. It does not enumerate tenants, call production APIs, or perform schema migrations. Start it only after the migration has completed and the API/worker encryption and signing keys have been provisioned consistently.
