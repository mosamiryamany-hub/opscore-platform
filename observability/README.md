# OpsCore observability stack

This directory contains the runtime observability stack for OpsCore: a durable metrics
collector, Prometheus rules, Alertmanager routing, Grafana dashboards, SLO budgets,
load profiles and chaos scenarios.

## Why a collector

OpsCore exposes process-local counters and a latency histogram on `/metrics`
(`backend/src/observability.js`). On serverless platforms every cold start resets those
counters, so a naive scrape produces false `rate()` spikes and wrong SLOs.

`collector/` receives the OTLP/HTTP JSON payload that the runtime already emits
(`exportOtlp`), keeps per-instance state, detects counter resets, and exposes one
monotonic aggregate on `/metrics` for Prometheus to scrape.

## Layout

| Path | Purpose |
| --- | --- |
| `collector/` | Durable aggregation service (no external dependencies) |
| `prometheus/` | Scrape config, SLI recording rules, alert rules, `promtool` unit tests |
| `alertmanager/` | Routing template rendered with `envsubst` at start |
| `grafana/` | Datasource/dashboard provisioning and the two dashboards |
| `slo/` | SLO definitions and error-budget arithmetic |
| `loadtest/` | k6 baseline and spike profiles |
| `chaos/` | Failure-injection scenarios with alert assertions |
| `scripts/` | Dashboard validation and alert-delivery verification |

## Run the stack

```bash
export OPSC_COLLECTOR_HMAC_KEY="$(openssl rand -hex 32)"
export OPSC_COLLECTOR_METRICS_TOKEN="$(openssl rand -hex 32)"
export ALERT_CRITICAL_WEBHOOK_URL="https://…"   # real channel
export ALERT_WARNING_WEBHOOK_URL="https://…"    # real channel
docker compose -f observability/docker-compose.observability.yml up -d
```

Point the runtime at the collector:

```bash
OTEL_EXPORTER_OTLP_METRICS_ENDPOINT=https://collector.example
```

The runtime signs each export; the collector rejects unsigned, stale or replayed payloads.

## Verify

```bash
node --test observability/collector/test/*.test.js
node --test observability/slo/test/*.test.js
node --test backend/test/opscore_tracing.test.js
node observability/scripts/validate-dashboards.js
promtool check config observability/prometheus/prometheus.yml
promtool check rules observability/prometheus/rules/*.yml
promtool test rules observability/prometheus/tests/alerts.test.yml
```

CI runs all of the above in `.github/workflows/opscore-observability-gate.yml`.

## Retention

- Prometheus: `--storage.tsdb.retention.time=30d` (the SLO window) and a 20 GB size cap.
- Collector: `OPSC_COLLECTOR_RETENTION_MS` (default 7 days) prunes idle instance series.
- Grafana: no local metric storage; it reads Prometheus.

## What this stack does not do

- It does not ship logs. Redaction exists in the runtime (`observability.js`), but a log
  aggregator (for example Loki) is not part of this package.
- It does not create the operator's alert channel. Delivery must be proven with
  `scripts/verify-alert-delivery.js` against a real channel.