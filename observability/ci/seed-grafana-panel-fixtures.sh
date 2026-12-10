#!/usr/bin/env bash
set -euo pipefail

# Disposable CI-only dashboard fixtures. These are deliberately labelled and never
# written to a production datasource or external telemetry account.
now="$(date +%s)"
docker run --rm -e NOW="$now" -v observability_textfile-metrics:/metrics alpine:3.20 sh -ec '
  cat > /metrics/opscore-ci-dashboard-fixtures.prom <<EOF
opscore:sli_request_rate_5m{environment="ci",fixture="true"} 12
opscore:sli_error_ratio_5m{environment="ci",fixture="true"} 0.001
opscore:sli_error_ratio_1h{environment="ci",fixture="true"} 0.001
opscore:sli_latency_p50_5m{environment="ci",fixture="true"} 42
opscore:sli_latency_p95_5m{environment="ci",fixture="true"} 120
opscore:sli_latency_p99_5m{environment="ci",fixture="true"} 240
opscore:slo_burn_rate_1h{environment="ci",fixture="true"} 0.2
opscore:slo_burn_rate_6h{environment="ci",fixture="true"} 0.2
opscore:slo_error_budget_remaining_30d{environment="ci",fixture="true"} 0.9
opscore_collector_instances{environment="ci",fixture="true"} 1
opscore_collector_stale_instances{environment="ci",fixture="true"} 0
opscore_collector_counter_resets_total{environment="ci",fixture="true"} 0
opscore_backup_last_success_timestamp_seconds{environment="ci",fixture="true"} $((NOW - 600))
opscore_outbox_pending{environment="ci",fixture="true"} 2
opscore_credential_expiry_timestamp_seconds{environment="ci",fixture="true"} $((NOW + 7776000))
opscore_outbox_failed_total{environment="ci",fixture="true"} 0
opscore_outbox_delivered_total{environment="ci",fixture="true"} 0
probe_ssl_earliest_cert_expiry{job="blackbox-tls",instance="https://opscore.example.invalid",fixture="true"} $((NOW + 7776000))
pg_up{environment="ci",fixture="true"} 1
probe_success{job="blackbox-http",instance="https://opscore.example.invalid/api/health",fixture="true"} 1
EOF
'
now_ns="$(date +%s%N)"
curl --fail --silent --show-error -X POST http://127.0.0.1:3100/loki/api/v1/push \
  -H 'Content-Type: application/json' \
  --data-binary "{\"streams\":[{\"stream\":{\"service\":\"opscore-ci-fixture\",\"level\":\"info\"},\"values\":[[\"$now_ns\",\"CI dashboard fixture: synthetic telemetry; no production data\"]]}]}"
# Allow two scrapes at the initial counter values, then increment the counters and
# allow two more scrapes. This makes increase() panels return non-zero CI-only data.
sleep 35
docker run --rm -v observability_textfile-metrics:/metrics alpine:3.20 sh -ec '
  sed -i \
    -e "s/opscore_outbox_failed_total{environment=\\\"ci\\\",fixture=\\\"true\\\"} 0/opscore_outbox_failed_total{environment=\\\"ci\\\",fixture=\\\"true\\\"} 1/" \
    -e "s/opscore_outbox_delivered_total{environment=\\\"ci\\\",fixture=\\\"true\\\"} 0/opscore_outbox_delivered_total{environment=\\\"ci\\\",fixture=\\\"true\\\"} 8/" \
    /metrics/opscore-ci-dashboard-fixtures.prom
'
sleep 35
