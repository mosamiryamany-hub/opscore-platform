# Item 3 - Webhook replay deduplication: located evidence

Status: EVIDENCE + DESIGN. No production change, no code merged, item stays OPEN.
Date: 2027-01-01
Branch: `audit/backend-infrastructure-backlog-20270101`

## 1. Where the in-memory deduplication actually lives

File: `backend/src/webhook-verify.js` (144 lines)

- line 55: `const seen = new Map();` inside `createMemoryReplayStore({ limit = 5000 })`
- `has(key)` returns true while `seen.get(key) > Date.now()`, else deletes and returns false
- `add(key, expiresAt)` inserts and evicts the oldest entry once `seen.size > limit`
- `verifyWebhookDelivery(input)` calls `replayStore.has(deliveryId)` and throws
  `WebhookVerificationError('WEBHOOK_REPLAY_DETECTED')` on a hit, then `replayStore.add(...)`

The module's own docstring states the limitation:

> Small in-memory replay store. A receiver that runs more than one process
> should pass a shared implementation with the same interface instead.

Consequences, confirmed by reading the code:

1. A delivery replayed against a second process is not detected at all.
2. A delivery replayed after a restart is not detected (the map is empty again).
3. Eviction at 5,000 entries drops replay protection for the oldest keys before their
   expiry, so protection is also a function of traffic volume.

## 2. What already exists (so the fix is not built from scratch)

- `backend/src/webhook-idempotency.js` - only derives a key
  (`webhookIdempotencyKey(organizationId, deliveryId)`); no storage.
- `backend/src/commerce-order-inbox-consumer.js` - already durable:
  `integration_inbox` keyed by `(organization_id, consumer, dedupe_key)`,
  with permanent-code and max-attempt dead-lettering. This path is NOT in memory.
- `backend/sql/postgres/098_commerce_order_inbox.sql` - the inbox table.
- `async_idempotency_reservations` - existing reservation table in the schema inventory.
- `backend/src/webhook-dlq-replay.js` - durable DLQ replay with admin-role gating.

Conclusion: the audit's "deduplication in memory" is correct for the receiver-side replay
guard in `webhook-verify.js`, and incorrect for the commerce-order inbox path. The fix
must target the replay guard only, or it will damage a path that is already durable.

## 3. Required durable semantics

The existing interface is synchronous (`has`/`add`), which cannot be satisfied by a
database round trip. Therefore the durable version needs a reserve-once primitive:

```
reserve(deliveryId, expiresAt) -> { firstDelivery: boolean }
```

Implementation contract:

- table `webhook_replay_keys(delivery_id text PRIMARY KEY, expires_at timestamptz NOT NULL)`
- atomic claim: `INSERT INTO webhook_replay_keys (delivery_id, expires_at) VALUES ($1,$2)
  ON CONFLICT (delivery_id) DO NOTHING RETURNING delivery_id`
- row returned  -> first delivery, proceed
- no row        -> already reserved; if the stored `expires_at` has passed, the caller may
  reclaim it in the same transaction, otherwise reject as replay
- purge expired keys on a schedule; the unique constraint is the concurrency guarantee, not
  an application-level check
- the verifier must expose an async entry point; the current synchronous
  `verifyWebhookDelivery` must keep working unchanged for existing callers and tests

## 4. Why no patch was committed in this step

Changing the verifier's storage contract touches every receiver caller. Committing an
unwired implementation or an unrunnable test would be exactly the "closed by writing code"
failure the owner prohibited. The next step is: enumerate the callers of
`verifyWebhookDelivery`, add the async path, wire callers one at a time, and attach a
concurrent-duplicate plus restart test as before/after evidence.
