# OpsCore observability stack

This directory contains the self-hosted observability stack: a durable metrics collector,
Prometheus rules with runtime environment expansion, Alertmanager routing, Grafana dashboards, SLO budgets, load profiles,
chaos scenarios, and a Loki + Promtail log pipeline.

## Components

| Component | Function |
| --- | --- |
| Runtime | Structured JSON logs with in-process redaction, Prometheus metrics and OTLP metrics export |
| Collector | Durable per-instance OTLP aggregation, counter-reset handling and aggregate metrics |
| Prometheus | Scraping, recording rules, alert rules and 30-day metric retention |
| Alertmanager | Severity-based routing to operator-owned warning/critical HTTPS receivers |
| Grafana | Runtime/SLO and security/business dashboards, with Prometheus, PostgreSQL and Loki datasources |
| Loki | Filesystem-backed log aggregation with 30-day retention |
| Promtail | Docker container log discovery and pre-shipping redaction of bearer tokens, JWTs, email addresses and phone numbers |
| Exporters | Node, PostgreSQL and blackbox HTTP/TLS metrics |

## Run the stack

Set secrets in the operator's protected environment or an untracked env file. Do not commit
these values or paste them into tickets/chat.

```sh
export OPSC_COLLECTOR_HMAC_KEY="$(openssl rand -hex 32)"
export OPSC_COLLECTOR_METRICS_TOKEN="$(openssl rand -hex 32)"
export GF_SECURITY_ADMIN_PASSWORD="$(openssl rand -base64 32)"
export ALERT_CRITICAL_WEBHOOK_URL="https://<operator-owned-critical-receiver>"
export ALERT_WARNING_WEBHOOK_URL="https://<operator-owned-warning-receiver>"
docker compose -f observability/docker-compose.observability.yml up -d
```

All published observability ports bind to `127.0.0.1` by default. This includes Grafana,
Prometheus, Alertmanager, Loki, the collector and exporters. Use an authenticated local
reverse proxy or SSH/VPN tunnel for operator access. Do not expose these ports directly to
the public Internet. An operator may set `OPSC_OBSERVABILITY_BIND_ADDRESS` to a private
interface only after applying network ACLs, TLS and authentication at the perimeter.

For the optional direct Prometheus scrape, set `OPSC_RUNTIME_METRICS_TARGET` to the runtime's reachable private service target. The default `backend:8080` is only a compatibility default; the OpsCore self-hosted Compose service is named `app` and listens on port `3000`, so set `OPSC_RUNTIME_METRICS_TARGET=app:3000` when both projects share a private Docker network. Separate Compose projects do not share service DNS automatically.

Point the runtime at the collector's authenticated OTLP/HTTP endpoint:

```sh
OTEL_EXPORTER_OTLP_METRICS_ENDPOINT=https://collector.example
```

The runtime signs each export; the collector rejects unsigned, stale or replayed payloads.
The collector token and HMAC key must be provisioned independently and consistently for
the runtime and collector.

## Verify

```sh
node --test observability/collector/test/*.test.js
node --test observability/slo/test/*.test.js
node --test backend/test/opscore_tracing.test.js
node observability/scripts/validate-dashboards.js
node observability/scripts/validate-log-pipeline.js
promtool check config observability/prometheus/prometheus.yml
promtool check rules observability/prometheus/rules/*.yml
promtool test rules observability/prometheus/tests/alerts.test.yml
docker compose -f observability/docker-compose.observability.yml config
```

CI runs these checks in `.github/workflows/opscore-observability-gate.yml`.

## Retention

- Prometheus: 30 days, with a 20 GB size cap.
- Loki: 30 days, with filesystem-backed chunks and compactor retention.
- Collector: `OPSC_COLLECTOR_RETENTION_MS` (default 7 days) prunes idle instance series.
- Promtail: persistent positions volume prevents routine container restarts from replaying all log files.

## Security and qualification boundaries

- Promtail redacts bearer tokens, JWTs, email addresses and phone numbers before shipping.
  Runtime structured logging has its own sensitive-field and secret-value redaction.
- Loki authentication is disabled inside the Compose network. Host-published ports are
  therefore loopback-only by default; never publish Loki directly to an untrusted network.
- The Docker socket is mounted read-only for Docker service discovery. Read-only mount flags
  do not make the Docker API harmless; restrict access to the host and Docker daemon.
- Alertmanager configuration only proves routing configuration. A successful API acceptance
  is not proof that the operator's external channel received the alert; confirm delivery
  with `observability/scripts/verify-alert-delivery.js` and a real operator-owned channel.
- CI/config validation does not prove that a buyer host has deployed the stack, that the
  buyer's dashboards show live data, or that alert delivery reached a real channel.
- The observability stack is separate from `backend/docker-compose.self-hosted.yml`.
  Join the services through an explicitly managed private Docker network or route the
  runtime to the collector through a protected private endpoint; do not assume the two
  Compose projects can resolve one another's service names automatically.
