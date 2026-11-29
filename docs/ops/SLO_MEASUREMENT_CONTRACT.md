# OpsCore SLO and Runtime Measurement Contract

**Status:** Instrumentation contract; production SLO targets and measured compliance are NOT YET CERTIFIED.

## 1. Measurement boundary

The application currently records process-local HTTP request count, HTTP 5xx count, total request time, per-route counts/averages, and a fixed-bucket request-latency histogram. The histogram is exported through the existing authenticated `/metrics` Prometheus endpoint and is also exposed in the authenticated runtime-observability snapshot.

The histogram buckets are fixed at 50, 100, 250, 500, 1,000, 2,500, 5,000 and 10,000 milliseconds, plus +Inf. The metric uses no dynamic route, tenant, user, or request-id labels, so it does not create unbounded Prometheus series or expose personal data. Counters and histogram use process start-time boundaries and cumulative temporality; the external collector must handle resets when an instance restarts.

## 2. Explicit limits

This telemetry is **process-local and resets when an instance restarts**. It does not independently aggregate all Vercel serverless instances, survive cold starts, or provide a 30-day history. A successful local/CI histogram test is not a production SLO result. A successful Vercel deployment or an empty short-window log search is also not proof of availability or latency compliance.

Production measurement requires a durable external collector/observability store configured through `OTEL_EXPORTER_OTLP_METRICS_ENDPOINT` or `OTEL_EXPORTER_OTLP_ENDPOINT` that:
- scrapes or ingests all active runtime instances without losing per-instance counter resets;
- stores request count, 5xx count, and latency histogram data with deployment and environment identity;
- retains the agreed measurement window;
- calculates P50/P95/P99 from histogram buckets with correct aggregation semantics;
- alerts on sustained burn-rate/error-budget thresholds and verifies alert delivery.

## 3. SLI definitions to approve

| SLI | Definition | Current source |
|---|---|---|
| Request volume | Eligible HTTP request count | `opscore_http_requests_total` |
| Server error ratio | HTTP 5xx / eligible requests | `opscore_http_errors_total` (process-local 5xx counter; external aggregation required) |
| Latency distribution | Cumulative HTTP duration histogram | `opscore_http_request_duration_ms_bucket`, `_sum`, `_count` |
| Route diagnostic | Request count, 5xx count and average latency by normalized route | Authenticated runtime-observability snapshot |
| Availability | Successful eligible requests / eligible requests, with explicit exclusions for health probes, metrics scraping and intentionally held routes | Not yet defined against an external, durable source |

## 4. Targets and approval

No numeric SLO target is invented by this change. The service owner must approve:
- availability objective and measurement window;
- P95/P99 latency thresholds by route class;
- error-budget policy and burn-rate windows;
- exclusions (health probes, release holds, client 4xx, static assets, maintenance);
- alert destinations, on-call owner, and tested escalation.

Until these are approved and backed by retained production telemetry, the project status must remain `SLO_UNVERIFIED`.

## 5. Required acceptance

1. Unit tests prove histogram bucket monotonicity, sum/count consistency and safe Prometheus exposition.
2. Runtime tests verify that every response completed through `res.end` increments exactly one observation, including 4xx/5xx. Aborted client sockets that never reach `res.end` are not currently counted and must be accounted for by a separate edge/request metric.
3. A multi-instance test proves that external aggregation handles counter resets and no sample double-counting occurs.
4. A production observation window long enough for the approved SLO must be recorded against an immutable deployment identity.
5. P50/P95/P99, error ratio, burn rate and alert delivery must be retained as evidence with exact start/end timestamps.

**Current decision:** instrumentation improved; measured production SLO compliance remains unproven.
