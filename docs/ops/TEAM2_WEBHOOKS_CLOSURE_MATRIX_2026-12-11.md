# Team 2 — Webhooks / integrations matrix (items 144–153, 156–159)

- Base examined: current `main` at branch creation (`team-2/webhooks-integrations-closure`)
- Rule: reuse existing implementation; no parallel stack; no central ledger edits; no merge by this team branch alone

| ID | Title | On main before this PR | Added in this PR | Evidence |
|----|-------|------------------------|------------------|----------|
| 144 | Rebuild webhook PR family on fresh base | Implementation already on main (`077`, worker, DLQ, idempotency) | Branch/PR documents matrix only; no duplicate stack | This matrix + existing modules |
| 145 | Idempotency-Key on all send paths | `webhook-idempotency.js` + worker header `idempotency-key` | Contract test | `backend/test/webhook-idempotent-delivery.test.js`, `webhook-signature-timestamp-contract.test.js` |
| 146 | Transactional outbox | Durable `webhook_deliveries` queue + `integration_outbox` tables; enqueue paths in store | Contract/docs only | `077_webhook_retry_dlq.sql`, `store.enqueueWebhookEvent` |
| 147 | Message + audit one transaction | DLQ replay writes delivery + `audit_log` in one signed tenant TX | Contract test | `webhook-dlq-replay.js` + tests |
| 148 | Worker crash / lease / concurrent delivery | `lease_until`, `FOR UPDATE SKIP LOCKED`, expired-lease reclaim | Contract test | `postgres-webhook-worker.js` + tests |
| 149 | Backoff + jitter + max attempts | `retryDelayMs` exponential+jitter; `max_attempts` 1–20 | Contract test | worker tests |
| 150 | DLQ admin replay / redrive | `replayDeadLetter` + HTTP `/webhook-deliveries/:id/replay` | none (exists) | `webhook-dlq-replay.js`, server routes |
| 151 | Replay admin-only | `assertAdmin` owner/admin | none (exists) | tests non-admin forbidden |
| 152 | Tenant ownership before replay | org-scoped SELECT + session tenant | none (exists) | tests foreign-tenant refused |
| 153 | No duplicate effect on redrive | Idempotency key stable per org+delivery | none (exists) | idempotent-delivery test |
| 156 | Egress policy external services | `validateWebhookUrl` + `resolvePublicWebhookHost` + `httpsPostPinned` | Contract test | worker + `security-ssrf-negative` family |
| 157 | Signature + timestamp + replay resistance | `x-opscore-signature` / `x-opscore-timestamp` canonical `ts.event.body` | Contract test | worker deliver() |
| 158 | External destination failure handling | classifyResponse/Error → retry vs dead_letter; no silent success | none (exists) | worker tests |
| 159 | Telegram after webhook foundation | **Not implemented** — no Telegram client in worker | Explicit non-claim test | Requires real bot token + live send/receive; **OPEN residual** |

## Local verification (this branch)

```bash
node --test \
  backend/test/webhook-idempotent-delivery.test.js \
  backend/test/webhook-dlq-replay.test.js \
  backend/test/postgres-webhook-worker.test.js \
  backend/test/webhook-signature-timestamp-contract.test.js
```

## Residuals (not claimed CLOSED)

- Live multi-tenant concurrent delivery under production load
- Telegram (159) without buyer credentials and live round-trip
- Central ledger promotion (out of team-2 scope)
