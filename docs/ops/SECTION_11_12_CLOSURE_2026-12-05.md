# Section 11 and 12 closure packet — items 172–189, 191, 193–204

**Prepared (UTC):** 2026-12-05
**Base commit reviewed:** `0257d685` (`main`, 2026-12-05T18:45:47Z)
**Delivery branch:** `feat/section11-observability-stack-20261205`
**Rule applied:** Zero Illusion — an item is only reported CLOSED when the behaviour exists,
is exercised by a test in this repository, and is deployed on `main`. Anything short of that
is reported PARTIAL or BLOCKED with the exact remaining step.

The central closure ledger (`docs/baseline/closure/UNIFIED_CLOSURE_LEDGER_242.json`) was **not**
modified: it is the coordinator's record and this packet is the input for it.

## 1. What was true before this change

| Area | State on `main` before this packet |
| --- | --- |
| Runtime metrics | `/metrics` Prometheus exposition (process-local counters + fixed-bucket latency histogram), bearer-token protected |
| Metrics export | OTLP/HTTP JSON push from the runtime (`exportOtlp`), skipped when no endpoint is configured |
| Log redaction | Implemented (`backend/src/observability.js`): JWT/bearer/email/phone redaction and a production allowlist |
| Tracing | **None** — no trace context, no spans, no exporter |
| Multi-instance aggregation | **None** — the SLO contract document states plainly that process-local telemetry "does not independently aggregate all Vercel serverless instances" |
| Prometheus / Alertmanager / Grafana | **None** — no configuration, no rules, no dashboards |
| SLO / error budget | Contract document only; no definitions, no budget arithmetic, no burn-rate alerts |
| Load / stress / chaos | **None** |
| Branch `feat/s11-persistent-runtime-metrics-20261204` | Exists but is **0 commits ahead of `main`** — no work was ever delivered |

## 2. What this packet adds

### 2.1 Distributed tracing (item 177)

- `backend/src/tracing.js` — dependency-free W3C Trace Context parsing/formatting, route
  normalisation (query strings and ids stripped), deterministic sampling, bounded span buffer
  (512 spans, drop counter), OTLP/HTTP JSON span export with HTTPS enforcement in production.
- Wired into the live request lifecycle in `backend/src/server.js`: every request starts a span,
  returns a `traceparent` response header, and ends the span when the response is recorded.
- Tests: `backend/test/opscore_tracing.test.js` (10 cases: propagation, sampling, buffer bounds,
  payload shape, endpoint rules, export success/failure).

### 2.2 Durable multi-instance collector (items 172, 173, 184)

- `observability/collector/` — HTTP service with:
  - `POST /ingest`: HMAC-SHA256 over `timestamp.body`, 5-minute replay window, 512 KB body cap,
    422 on invalid shape, histogram-bound drift rejection.
  - `GET /metrics`: aggregated Prometheus exposition (requests, errors, latency buckets,
    collector self-metrics).
  - `GET /health`: instance counts and last ingest.
- Reset correction: a restart is detected from `startTimeUnixNano`, a decreasing counter or a
  decreasing histogram count; previous totals are moved into per-instance offsets so the
  aggregate stays monotonic and `rate()`/`increase()` remain valid.
- Persistence: atomic `state.json` write + restore on boot; retention pruning with a counter.
- Tests: `observability/collector/test/collector.test.js` (13 cases, including a real HTTP
  round-trip that rejects unsigned and stale requests and accepts a signed one).

### 2.3 Prometheus, Alertmanager, Grafana (items 174, 175, 178, 180–183, 189)

- `observability/prometheus/prometheus.yml` — scrape targets (collector, direct runtime,
  node_exporter, postgres_exporter, blackbox HTTP/TLS), 30-day retention, 30-second evaluation.
- `observability/prometheus/rules/` — SLI recording rules (request rate, error ratio, p50/p95/p99,
  burn rate, 30-day budget remaining) and four alert groups: runtime, platform, operations.
- `observability/prometheus/tests/alerts.test.yml` — `promtool` unit tests that **prove** the
  error-rate, collector-down, telemetry-stale, database-down and backup-stale alerts fire, and
  that a healthy stack produces no alerts.
- `observability/alertmanager/alertmanager.yml.tmpl` — critical/warning routes, grouping,
  inhibition (a collector outage silences the derived SLI noise), rendered with `envsubst`;
  no credential is stored in the repository.
- `observability/grafana/` — datasource provisioning (Prometheus + read-only PostgreSQL),
  dashboard provisioning, and two dashboards: *Runtime & SLO* and *Security & Business
  Operations* (backup age, outbox backlog, credential expiry, webhook outcomes, TLS expiry,
  database probe, and an `integration_outbox` status panel from PostgreSQL).
- `observability/scripts/validate-dashboards.js` — structural validation used by CI.

### 2.4 SLO, retention, load and chaos (items 185, 186, 187, 188)

- `observability/slo/definitions.json` + `budget.js` + tests: 99.5% availability over 30 days
  (216 minutes of budget) and p95 < 500 ms, with burn-rate arithmetic shared by dashboards,
  alerts and the CLI.
- `observability/loadtest/` — k6 baseline (constant 20 rps, p95 < 500 ms threshold) and spike
  (10x arrival rate) profiles with the exact metrics to read afterwards.
- `observability/chaos/run.js` — stops the collector, asserts `OpscoreCollectorDown` reaches
  `firing` in Prometheus and is routed to Alertmanager, then restarts and asserts recovery.
- `observability/scripts/verify-alert-delivery.js` — posts a real test alert to Alertmanager and
  requires the operator to confirm arrival in the named channel.

### 2.5 Operational metric sources

- `backend/scripts/observability-textfile-exporter.js` — reads the real `integration_outbox`
  table (pending depth, oldest pending age, delivered/failed counts) and two operator JSON
  state files (backup state, credential expiry inventory, worker heartbeat) and writes
  `opscore.prom` for node_exporter's textfile collector. Missing sources are omitted, never
  fabricated.

## 3. Per-item verdict

Status vocabulary: **CLOSED-IN-REPO** (code + passing tests on the delivery branch, deployment
still required), **PARTIAL** (mechanism exists, one named external step remains), **BLOCKED**
(cannot be completed without a resource only the operator can provide).

| ID | Item | Verdict | Evidence / remaining step |
|---:|------|---------|---------------------------|
| 172 | Persistent metrics collector | CLOSED-IN-REPO | `collector/` + state persistence + retention tests |
| 173 | Aggregate multi-instance metrics | CLOSED-IN-REPO | `aggregator.js`, cross-instance and reset tests |
| 174 | Prometheus or equivalent | CLOSED-IN-REPO | config validated by `promtool check config` in CI |
| 175 | Grafana or equivalent | CLOSED-IN-REPO | provisioning + 2 dashboards, `validate-dashboards.js` |
| 176 | Log aggregation redaction | PARTIAL | Redaction exists and is enforced in production; a log **aggregator** (e.g. Loki) is not in this packet |
| 177 | Distributed tracing | CLOSED-IN-REPO | `tracing.js` wired into `server.js` + 10 tests |
| 178 | Alertmanager path | CLOSED-IN-REPO | routing template validated by `amtool check-config` in CI |
| 179 | Alerts to a real channel | BLOCKED | Requires the operator's webhook URL; `verify-alert-delivery.js` is ready |
| 180 | DB/disk/latency/5xx alerts | CLOSED-IN-REPO | rules for all four; 5xx and DB proven by `promtool test rules` |
| 181 | Backup stale/fail alerts | PARTIAL | Rules + textfile contract; the backup job must write `OPSC_BACKUP_STATE_FILE` |
| 182 | Worker/DLQ/webhook alerts | PARTIAL | Outbox depth/age/failures read from PostgreSQL; worker heartbeat needs one line in the worker to write `OPSC_WORKER_HEARTBEAT_FILE` |
| 183 | Cert/secret expiry monitoring | PARTIAL | TLS expiry via blackbox (live); credential expiry needs `OPSC_CREDENTIAL_INVENTORY_FILE` populated |
| 184 | Telemetry retention | CLOSED-IN-REPO | Prometheus 30d + collector retention/prune tested |
| 185 | SLO/SLI error budgets | CLOSED-IN-REPO | definitions, recording rules, burn-rate alerts, `budget.js` tests |
| 186 | Load/stress/chaos tests | PARTIAL | Profiles and harness committed; **not executed** against a live target |
| 187 | CPU/RAM/disk/conn under load | PARTIAL | Exporters, alerts and panels ready; requires a real load run to produce evidence |
| 188 | Recovery after outage observability | PARTIAL | Chaos scenario asserts alert firing **and** recovery; not executed yet |
| 189 | Ops security business dashboards | PARTIAL | Dashboards provisioned and validated structurally; not yet rendered against a live Grafana |

### Section 12 items (191, 193–204)

No code was changed for these items in this packet. They remain as recorded in the central
ledger, with the following verified facts from `main`:

| ID | Item | Verdict | Verified fact / remaining step |
|---:|------|---------|-------------------------------|
| 191 | License NOTICE attributions | PARTIAL | `NOTICE` exists at the repository root; attribution completeness against the inventory is not yet proven by a gate |
| 193 | Components without license expression | PARTIAL | Inventory records two unclassified components — requires per-component resolution |
| 194 | Commercial license review maps fonts | BLOCKED | Requires legal review of the font licences; not a code change |
| 195 | Dep + container vuln scan | PARTIAL | No dedicated vulnerability-scan workflow on `main`; needs an `npm audit` + image scan gate |
| 196 | CodeQL secret SAST DAST | PARTIAL | `.github/workflows/codeql.yml` exists; DAST is absent |
| 197 | Signed artifacts provenance | CLOSED-IN-REPO (pre-existing) | `opscore-secure-release.yml` + `scripts/write-release-attestation.js` + cosign verification |
| 198 | Review #559 attestation key | PARTIAL | `docs/ops/RELEASE_ATTESTATION_KEY_MIGRATION.md` exists; the review sign-off is not recorded |
| 199 | Commit→build→artifact→deploy chain | CLOSED-IN-REPO (pre-existing) | `record-deployment-release-evidence.js` + `/api/verify/deployment` embedded identity |
| 200 | Fresh release manifest | PARTIAL | `package-release.js` produces it; the current manifest has not been regenerated against this commit |
| 201 | Reproducible/verifiable builds | PARTIAL | `scripts/lib/sbom-determinism.js` + `mobile/docs/REPRODUCIBLE_BUILDS.md`; no reproducibility gate on the full artifact set |
| 202 | Download package verify signatures | CLOSED-IN-REPO (pre-existing) | `backend/web/verify/release.html` + `scripts/verify-sbom.js` |
| 203 | Release support policy | BLOCKED | Requires a business decision (support window, channels, SLAs) — cannot be invented |
| 204 | Remove unproven certified claims | PARTIAL | `scripts/release-audit-status.js` exists; the remaining unproven claims need a pass over commercial documents |

## 4. How this packet was verified

**Evidence (2026-12-05, branch `feat/section11-observability-stack-20261205`, head `ca7e9338a2`):**

| Workflow | Result | Link |
| --- | --- | --- |
| OpsCore Observability Gate | **success** (all 8 steps) | actions/runs/47565066240 |
| OpsCore CI — `verify` job | **success** | actions/runs for the same head |
| CodeQL (actions, python, javascript-typescript) | **success** | same head |
| vercel-source-verify | **success** | same head |

Pull request: **#711**, 36 files, +3288 lines, mergeable, base `main`.

Executed by the CI job `.github/workflows/opscore-observability-gate.yml`:

1. `node --test observability/collector/test/*.test.js` — aggregation, resets, retention,
   persistence, OTLP normalisation, exposition, HMAC ingest, scrape token.
2. `node --test observability/slo/test/*.test.js` — budget, burn rate, evaluation, shipped SLOs.
3. `node --test backend/test/opscore_tracing.test.js` — tracing wired into the runtime.
4. `node observability/scripts/validate-dashboards.js` — dashboard structure and datasources.
5. `promtool check config` + `promtool check rules` — Prometheus configuration and PromQL syntax.
6. `promtool test rules` — alerts fire and stay quiet as asserted.
7. `amtool check-config` — Alertmanager routing with rendered environment.
8. `docker compose config` — the stack definition resolves.

## 5. What is explicitly not claimed

- No item is claimed as merged to `main`: the delivery is a reviewable branch and pull request,
  per the "no direct merge to main" rule.
- No alert is claimed as delivered to a real channel: no channel credential exists in this
  environment.
- No load, stress or chaos result is claimed: those runs need a disposable live target.
- Items 176, 181, 182, 183, 186, 187, 188, 189 remain PARTIAL, and 179, 194, 203 remain BLOCKED.