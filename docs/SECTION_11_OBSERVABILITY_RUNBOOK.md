# OpsCore observability runbook

Every alert in `observability/prometheus/rules/` points at a section of this page.

## Architecture

```
OpsCore runtime (every instance)
  |  /metrics (Prometheus text, bearer token)      <- self-hosted / long-lived
  |  OTLP/HTTP JSON metrics + traces (HMAC signed)  <- serverless / Vercel
  v
Durable collector  ---> Prometheus (30d retention) ---> Alertmanager ---> real channel
                                   |
                                   +---> Grafana (runtime/SLO + security/business)
```

The collector exists because OpsCore telemetry is process-local: it detects per-instance
counter resets and keeps the aggregate monotonic, so `increase()`/`rate()` stay correct
across serverless cold starts.

## High error rate

`OpscoreHighErrorRate` fires when the 5xx ratio exceeds 2% for 5 minutes.

1. Grafana → *Runtime & SLO*: identify the spike window and whether latency rose first.
2. Check `/api/health` (blackbox probe) and `pg_up`; a database outage usually explains it.
3. Inspect structured logs for `errorCode` values (logs are redacted; no PII is emitted).
4. If the cause is a bad deploy, roll back and confirm the burn-rate alert resolves.

## Latency

`OpscoreElevatedLatencyP95` fires above 500 ms p95 for 10 minutes.

1. Compare p50/p95/p99: a p95-only rise is usually a slow dependency.
2. Check PostgreSQL connection saturation and host CPU.
3. Look for an N+1 pattern in the affected route using the route label in the histogram.

## Error budget

`OpscoreErrorBudgetBurnFast` (14.4x over 1h) and `OpscoreErrorBudgetBurnSlow` (6x over 6h)
implement the standard multi-window burn-rate policy for the 99.5% / 30-day objective.
`node observability/slo/budget.js --input observations.json` computes the remaining budget.

## Collector down

1. `docker compose -f observability/docker-compose.observability.yml ps collector`.
2. Inspect collector logs; the usual causes are a missing `OPSC_COLLECTOR_HMAC_KEY` or an
   unwritable state directory.
3. State is persisted atomically to `state.json`; a restart resumes the aggregate.

## Database

1. `pg_up == 0` means the exporter cannot reach PostgreSQL — verify the connection string
   and that the database is running.
2. Connection saturation above 80% of `max_connections` precedes most outages; raise the
   pool limit or the server limit before it trips.

## Backup

1. `OpscoreBackupStale` — no successful backup for 26 hours.
2. `OpscoreBackupFailures` — the backup job is failing; check the systemd unit journal.
3. `OpscoreBackupVerificationFailed` — the restore drill did not verify; treat as a
   data-safety incident and escalate.

## Worker

1. `OpscoreWebhookOutboxBacklog` / `OpscoreWebhookOutboxStalled` — the operational worker is
   not draining `integration_outbox`. Check the worker process and delivery errors.
2. `OpscoreWebhookDeliveryFailures` — endpoints are rejecting deliveries; inspect the
   failure codes before replaying from the admin DLQ surface.

## Delivering a test page

```
OPSC_ALERTMANAGER_URL=https://alertmanager.example \
OPSC_ALERT_DELIVERY_CHANNEL='#ops-critical' \
node observability/scripts/verify-alert-delivery.js
```

Confirm the message arrived in the named channel. An accepted API call is not delivery.