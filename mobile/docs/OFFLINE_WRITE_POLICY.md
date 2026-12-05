# OpsCore Mobile Offline-Write Policy

**Policy owner:** OpsCore product/security owners  
**Policy version:** `opscore.mobile-offline-write.v1`  
**Applies to:** native mobile app only; the browser PWA remains a public read-only shell.

## Allowed writes while offline

The app may persist only authenticated, operator-initiated field work associated with the active server/user/organization scope:

- appointment check-in and safety acknowledgement;
- on-my-way and technician location-trail events covered by the mobile API contract;
- mission-room operational actions explicitly exposed by the current app;
- captured evidence files that are encrypted locally and uploaded through the resumable evidence protocol.

The app must not create offline users, organizations, permissions, invitations, server origins, credentials, arbitrary administrative mutations, or browser/PWA writes.

## Limits

- Generic sync events are sent in batches of at most 100 rows.
- Evidence replay processes at most 20 queued evidence records per flush.
- An evidence file is at most 5 MiB; chunk size is server-provided and the client rejects invalid chunk metadata.
- A local queue is bounded by available encrypted device storage. When the device cannot persist a new item, the write is rejected visibly before it is acknowledged as queued; existing queued work is never silently evicted.
- Transport failures use bounded exponential retry/backoff. Authentication and authorization failures stop replay rather than consuming retries.
- The app keeps encrypted evidence until the server returns a committed attachment with a matching whole-file SHA-256.

The product owner must set an operational device-storage quota before production rollout. Until that value is approved and measured on supported low-end devices, storage-exhaustion acceptance remains `BLOCKED`, not `PASS`.

## Conflict and replay policy

Stable client event IDs and evidence IDs are idempotency keys. An identical server replay may be acknowledged as `duplicate`; it must not create a second side effect. A payload mismatch for an already-used idempotency key is a conflict and is never automatically retried.

A server conflict is shown in Sync Center using safe metadata only. The app does not merge local and server payloads. Conflicts requiring a merge remain open for an explicit operator choice or governed server/manual reconciliation. No conflict resolution may delete the local queued record without a durable server result or an explicit user action with an auditable reason.

## Identity, expiry, and recovery

Every queue, evidence item, cache entry, and persisted sync gate is scoped by normalized HTTPS server origin, user ID, and organization ID. A scope change stops new requests for the previous scope. HTTP 401 requires reauthentication and clears only after `/me` proves the same user and organization; HTTP 403 requires explicit permission retry. Both conditions preserve encrypted work.

SQLCipher key loss, a failed keychain read, a failed migration, or an invalid ciphertext is fail-closed. The app must not open a plaintext fallback, replace the database, or discard queued work. Recovery requires restoring the device key/database through an approved platform procedure or exporting the encrypted evidence under an approved support workflow.

## Acceptance boundary

Source and CI tests prove contracts only. Physical Android/iOS tests must separately prove process termination, network interruption, camera/location/photo permissions, screen-reader behavior, keyboard/focus navigation, touch-target usability, low-end performance, and real signing/install/upgrade. Missing physical evidence stays `BLOCKED`.
