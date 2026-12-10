# Closure item 189 — Grafana runtime evidence

**Ledger item:** 189 — Ops security business dashboards  
**Disposition:** CLOSED at the repository / isolated-runtime CI acceptance boundary only.  
**Verification time (UTC):** 2026-12-10T17:04:41.225Z

## Source and run identity

- Tested source commit: `1b39d812126cc2afff032635d0445a2e8916506a`.
- Current `main` evidence-update base: `779a73741ec2232e74dbf0cfd916c1e6c7df0bcb`.
- The tested commit is an ancestor of that base. Commit #832 (`779a73741ec2232e74dbf0cfd916c1e6c7df0bcb`) changed only the closure-ledger JSON and Markdown projection; it did not change observability dashboards, the Grafana runtime verifier, datasource configuration, or runtime code.
- Workflow run: [48600105888 — OpsCore Observability Runtime Evidence](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/48600105888).
- Job: `grafana-dashboard-render` (job ID `149343610244`).
- Artifact: [observability-dashboard-renders — artifact 16428954752](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/48600105888/artifacts/16428954752).
- Uploaded ZIP SHA-256: `f9b0e54d6d8c29f8d4a5ea953ba5644579d4f48f945e9472b1ab0ca0b3de9bbc`.

## Observed results

| Acceptance check | Result |
|---|---:|
| Grafana runtime | 11.3.0, database `ok` |
| Datasources | 3/3 healthy: Loki, PostgreSQL, Prometheus |
| Required dashboards | 2/2 provisioned |
| Dashboard image render | 2/2 HTTP 200 PNG |
| Ops Runtime dashboard image | 81,274 bytes |
| Security & Business dashboard image | 108,962 bytes |
| PostgreSQL outbox query | PASS, 4 rows / 4 statuses |
| Outbox statuses returned | `queued`, `processing`, `delivered`, `failed` |
| Panel-level query acceptance | 14/14 passed |
| Empty/failing panels | 0 |

The job log records:
- `grafana-render: grafana healthy, version 11.3.0`
- `grafana-render: dashboards=2 rendered=2/2`
- `grafana-render: postgres-dashboard-query=PASS rows=4 statuses=delivered,failed,processing,queued`
- `grafana-render: per-panel acceptance=14/14 expected=14`

The artifact contains the machine-readable runtime report, the panel acceptance report, and both dashboard PNG renders. These were downloaded and inspected; the evidence reports all 14 panels as `ok: true`, with no empty panels.

## Boundary and exclusions

This closes the dashboard implementation/runtime acceptance gap recorded for item 189: both provisioned dashboards rendered against a running Grafana instance, each required datasource reported healthy, the PostgreSQL dashboard query returned every canonical outbox state, and all panel queries returned data.

This evidence came from an ephemeral, isolated GitHub Actions stack with CI telemetry fixtures. It does **not** establish:
- Production Grafana availability or live production data quality.
- Buyer-host deployment or operational acceptance.
- Delivery of alerts to a real operator destination (item 179 remains BLOCKED).
- Any independent certification.

Do not reuse this evidence to close item 179 or to claim Production/buyer-host sign-off.
