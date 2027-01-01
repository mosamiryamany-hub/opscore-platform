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

## 4. Implementation landed on the isolated branch (not merged, not deployed)

Commits on `audit/backend-infrastructure-backlog-20270101`:

| File | Commit | Purpose |
|---|---|---|
| `backend/src/webhook-replay-store.js` | `117b9060435d` | durable store: atomic claim, expiry reclaim, purge |
| `backend/sql/postgres/129_webhook_replay_keys.sql` | `61923f3c2e78` | `webhook_replay_keys` table, PK uniqueness, expiry index |
| `backend/src/webhook-verify.js` | `e3987e790c31` | `verifyWebhookDeliveryAsync`, signature checked before the claim |
| `backend/test/webhook-replay-store.test.js` | `32b9b0c6aa4c` | duplicate, 25-way race, expiry reclaim, purge, forged delivery, legacy regression |

The synchronous `verifyWebhookDelivery` and `createMemoryReplayStore` are unchanged, so
existing receivers keep working; the async path is opt-in.

### Behaviour actually executed (not asserted from reading)

The committed sources were loaded and run against a Postgres stand-in:

| Case | Result |
|---|---|
| first claim | `firstDelivery: true` |
| immediate duplicate | `firstDelivery: false` |
| 25 concurrent claims of one id | exactly **1** first delivery |
| async verify, valid delivery | `ok: true` |
| async verify, same delivery again | `WEBHOOK_REPLAY_DETECTED` |
| async verify, tampered signature | `WEBHOOK_SIGNATURE_MISMATCH`, **0** keys written |
| legacy memory store, valid then repeat | `ok: true` then `WEBHOOK_REPLAY_DETECTED` (no regression) |

### Still open for item 3

1. The migration must be applied to a real database and the table inspected before this is
   claimed as deployed. It has not been applied anywhere.
2. No production receiver currently injects a shared store: a repository search for
   `verifyWebhookDelivery` returns only the module itself and one test. Wiring the real
   receiver to `verifyWebhookDeliveryAsync` + `createDurableReplayStore` is the next step.
3. The purge must be scheduled (worker cron) or expired rows accumulate.
4. `backend/test/*.test.js` has not been executed here; the sandbox proved the logic, CI
   must prove the suite.
