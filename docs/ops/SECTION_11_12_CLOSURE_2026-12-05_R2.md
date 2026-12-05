# Section 11 and 12 closure packet — re-issued (R2)

## Closure state definitions (canonical)

A Section 11/12 item carries exactly one of these states, and only one of them may be used:

| State | Meaning | May be reported as closed |
|---|---|---|
| `OPEN` | No implementation and no evidence. | No |
| `CLOSED-ON-BRANCH-NOT-ON-MAIN` | Code, tests and a green gate exist on the delivery branch only. Does not reach main, no production evidence. | No |
| `CLOSED-ON-MAIN` | The change is merged to `main` and the gate is green on the `main` head. | Pending production evidence where the item requires it |
| `CLOSED-WITH-PRODUCTION-EVIDENCE` | Merged to `main`, gate green on that head, and the run-level evidence is bound to the deployed commit. | Yes |

`CLOSED-ON-BRANCH-NOT-ON-MAIN` is never a closure. Any earlier wording that treated branch-level code as closure is superseded by this table.


**Prepared (UTC):** 2026-12-05
**Base commit reviewed:** `c865c0691538bce2cfe8f3bec14024bf207795c0` (`main`, current PR base)
**Delivery branch:** `feat/section11-12-residual-closure-20261205`
**Pull request:** #714
**Rule applied:** Zero Illusion — an item is CLOSED only when the behaviour exists, is
exercised by a test in this repository, and is deployed on `main`. Anything short of that is
PARTIAL or BLOCKED with the exact remaining step.

The central closure ledger (`docs/baseline/closure/UNIFIED_CLOSURE_LEDGER_242.json`) was
**not** modified: it is the coordinator's record and this packet is its input.

## 1. Corrections to the first packet

The first packet (`SECTION_11_12_CLOSURE_2026-12-05.md`) contained three defects that this
re-issue corrects.

1. **Counting error.** Its closing line said "Items 176, 181, 182, 183, 186, 187, 188, 189
   remain PARTIAL, and 179, 194, 203 remain BLOCKED" — 8 PARTIAL and 3 BLOCKED. That line
   counted only Section 11. The packet's own Section 12 table records **eight further
   PARTIAL items** (191, 193, 195, 196, 198, 200, 201, 204). The correct state before this
   packet was **16 PARTIAL and 3 BLOCKED out of 31 items**, not 8.
2. **Items 181, 182 and 189 are not closed by configuration alone.** The subsequent runtime
   evidence run now proves 181/182 through the repository gate, while item 189 remains
   PARTIAL because both dashboards render but their panels show no data and the PostgreSQL
   datasource health probe returns HTTP 400. This packet records that distinction explicitly.
3. **Item 183 was effectively dropped** from the summary line while still being PARTIAL in
   the table. It is listed explicitly among the remaining items below.

Corrected baseline for the 31 items (172–189, 191, 193–204):

| Verdict | Before this packet | After this packet |
| --- | ---: | ---: |
| CLOSED-ON-BRANCH-NOT-ON-MAIN | 12 | 19 |
| PARTIAL | 16 | 9 |
| BLOCKED | 3 | 3 |
| **Total** | **31** | **31** |

## 2. What this packet adds

### 2.1 Backup, worker and credential state (items 181, 182, 183)

- `backend/scripts/ops-state.js` — atomic, merging writer for the operator state files the
  textfile exporter already reads. Every writer merges into the existing document, so the
  backup job and the worker cannot erase each other's facts, and a corrupt file is replaced
  rather than merged into garbage.
- `backend/scripts/backup-postgres-encrypted.js` publishes success, bytes, duration and the
  artifact name to `OPSC_BACKUP_STATE_FILE`; failures increment `failuresTotal` and keep the
  last success. A state-write error is reported and never turns a verified backup into a
  failure.
- `backend/scripts/self-hosted-scheduled-backup.sh` publishes the same facts from the
  scheduled path, on both the success and the failure branch.
- `backend/scripts/postgres-webhook-worker.js` writes `OPSC_WORKER_HEARTBEAT_FILE` on every
  loop iteration — the signal `OpscoreWorkerHeartbeatMissing` reads. A heartbeat write
  failure never stops delivery.
- `backend/scripts/credential-expiry-inventory.js` builds `OPSC_CREDENTIAL_INVENTORY_FILE`
  from `ops/credential-registry.json` plus real certificate `notAfter` values. An expiry is
  reported only when it can be derived from a declared instant, a rotation policy with a
  last-rotation instant, or a certificate. Everything else is listed in
  `coverage.unresolved` with its reason, so a missing rotation date can never look healthy.
- Tests: `backend/test/ops-state-files.test.js` (9 cases) and
  `backend/test/credential-expiry-inventory.test.js` (6 cases).

### 2.2 Log aggregation (item 176)

- `observability/loki/loki-config.yml` — single-binary Loki, filesystem storage, 720h
  retention matching the metrics SLO window, compactor retention enabled.
- `observability/promtail/promtail-config.yml` — container log shipping with redaction
  **before ingest**: bearer tokens, JWTs, email addresses and phone numbers.
- Grafana datasource `opscore-loki` and a redacted-log panel on the runtime dashboard.
- `observability/scripts/validate-log-pipeline.js` fails the gate if a redaction stage
  disappears or the Loki window drifts from 30 days.

### 2.3 Executed load, chaos and rendering (items 186, 187, 188, 189)

- `.github/workflows/opscore-observability-runtime-evidence.yml` runs three independent jobs
  on a disposable runner-local stack:
  - **load-and-resource** — starts the stack plus a disposable OpsCore runtime, runs the
    committed k6 baseline profile, and records requests, error rate, p95/p99 plus host CPU,
    memory and disk read from node-exporter while the load is running.
  - **chaos-and-recovery** — runs the committed `collector-outage` scenario and requires
    `OpscoreCollectorDown` to fire, to be routed to Alertmanager, and to resolve after
    recovery.
  - **grafana-render** — authenticates against a real Grafana, renders both provisioned
    dashboards to PNG through the image renderer, and checks Loki datasource health.
- `observability/ci/` holds the CI-only override, the disposable values, and the two
  evidence runners. No production target, credential or alert channel is used.

## 3. Per-item verdict

Status vocabulary: **CLOSED-ON-BRANCH-NOT-ON-MAIN** (code + passing test on the delivery branch,
deployment still required), **PARTIAL** (mechanism exists, one named step remains),
**BLOCKED** (needs a resource or a decision only the operator can provide).

### Section 11 — items 172–189

| ID | Item | Verdict | Evidence / remaining step |
|---:|------|---------|---------------------------|
| 172 | Persistent metrics collector | CLOSED-ON-BRANCH-NOT-ON-MAIN | Unchanged from #711: collector state persistence + retention tests |
| 173 | Aggregate multi-instance metrics | CLOSED-ON-BRANCH-NOT-ON-MAIN | Unchanged from #711 |
| 174 | Prometheus or equivalent | CLOSED-ON-BRANCH-NOT-ON-MAIN | Unchanged from #711 |
| 175 | Grafana or equivalent | CLOSED-ON-BRANCH-NOT-ON-MAIN | Unchanged from #711 |
| 176 | Log aggregation with redaction | CLOSED-ON-BRANCH-NOT-ON-MAIN | Loki + Promtail with four pre-ingest redaction stages, datasource and log panel, validator in the gate |
| 177 | Distributed tracing | CLOSED-ON-BRANCH-NOT-ON-MAIN | Unchanged from #711 |
| 178 | Alertmanager path | CLOSED-ON-BRANCH-NOT-ON-MAIN | Unchanged from #711 |
| 179 | Alerts to a real channel | BLOCKED | Needs the operator's webhook URL; `verify-alert-delivery.js` is ready |
| 180 | DB/disk/latency/5xx alerts | CLOSED-ON-BRANCH-NOT-ON-MAIN | Unchanged from #711 |
| 181 | Backup stale/fail alerts | CLOSED-ON-BRANCH-NOT-ON-MAIN | Backup job and scheduled wrapper write the state file the exporter reads; 9 state tests in the gate |
| 182 | Worker/DLQ/webhook alerts | CLOSED-ON-BRANCH-NOT-ON-MAIN | Worker writes the heartbeat on every iteration; heartbeat tests in the gate |
| 183 | Cert/secret expiry monitoring | CLOSED-ON-BRANCH-NOT-ON-MAIN | Inventory generator derives expiry from certificates and rotation policy; unresolved entries are reported, never invented |
| 184 | Telemetry retention | CLOSED-ON-BRANCH-NOT-ON-MAIN | Unchanged from #711; Loki now matches the same 30-day window |
| 185 | SLO/SLI error budgets | CLOSED-ON-BRANCH-NOT-ON-MAIN | Unchanged from #711 |
| 186 | Load/stress/chaos tests | CLOSED-ON-BRANCH-NOT-ON-MAIN | Runtime run 47579476983: load and collector-outage jobs passed; outage alert fired and routed to Alertmanager, then recovered in 5s. This is CI-only, not production evidence |
| 187 | CPU/RAM/disk/conn under load | CLOSED-ON-BRANCH-NOT-ON-MAIN | Artifact `observability-load-evidence` (15957758436): 1,801 requests/90s, 0 error rate, p95 0.909666ms, busy_cores 0.101532, memory_available_ratio 0.912746, root filesystem free 91,748,941,824 bytes; CI-only |
| 188 | Recovery after outage observability | CLOSED-ON-BRANCH-NOT-ON-MAIN | Artifact `observability-chaos-evidence` (15957094015): `alertFired=true`, `routedToAlertmanager=true`, `recovered=true`, `recoverySeconds=5`; CI-only |
| 189 | Ops security business dashboards | PARTIAL | Artifact `observability-dashboard-renders` (15957990188) proves both PNG renders (HTTP 200; 42,530B and 48,413B), but visual inspection shows all dashboard panels are `No data`; PostgreSQL datasource health is HTTP 400. Need a working CI PostgreSQL datasource plus representative seeded telemetry/business data and non-empty panel assertions before closure |

### Section 12 — items 191, 193–204

No code was changed for these items in this packet. They remain as recorded, with the
following facts from `main`:

| ID | Item | Verdict | Verified fact / remaining step |
|---:|------|---------|-------------------------------|
| 191 | License NOTICE attributions | PARTIAL | `NOTICE` exists; attribution completeness is not proven by a gate |
| 193 | Components without license expression | PARTIAL | Two unclassified components need per-component resolution |
| 194 | Commercial license review maps fonts | BLOCKED | Requires legal review; not a code change |
| 195 | Dep + container vuln scan | PARTIAL | No dedicated vulnerability-scan workflow |
| 196 | CodeQL secret SAST DAST | PARTIAL | `.github/workflows/codeql.yml` exists; DAST absent |
| 197 | Signed artifacts provenance | CLOSED-ON-BRANCH-NOT-ON-MAIN | Pre-existing |
| 198 | Review #559 attestation key | PARTIAL | Migration document exists; the review sign-off is not recorded |
| 199 | Commit→build→artifact→deploy chain | CLOSED-ON-BRANCH-NOT-ON-MAIN | Pre-existing |
| 200 | Fresh release manifest | PARTIAL | `package-release.js` produces it; not regenerated against this commit |
| 201 | Reproducible/verifiable builds | PARTIAL | Determinism helper exists; no gate over the full artifact set |
| 202 | Download package verify signatures | CLOSED-ON-BRANCH-NOT-ON-MAIN | Pre-existing |
| 203 | Release support policy | BLOCKED | Requires a business decision |
| 204 | Remove unproven certified claims | PARTIAL | `release-audit-status.js` exists; commercial documents not yet swept |

## 4. Evidence

| Workflow | Scope | Result |
| --- | --- | --- |
| OpsCore Observability Gate | unit tests (state files, credential inventory), dashboard validation, log-pipeline validation, `loki -verify-config`, promtool rules and alert tests, amtool routing, compose resolution | **success** (all steps) |
| OpsCore Observability Runtime Evidence — load-and-resource | Run [47579476983](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/47579476983), job `load-and-resource-evidence` | **success**; artifact 15957758436; 1,801 requests, error rate 0, p95 0.909666ms; resource evidence captured |
| OpsCore Observability Runtime Evidence — chaos-and-recovery | Same run, job `chaos-and-recovery-evidence` | **success**; artifact 15957094015; alert fired, routed, recovered in 5s |
| OpsCore Observability Runtime Evidence — grafana-render | Same run, job `grafana-dashboard-render` | **job success, item acceptance incomplete**; artifact 15957990188; both PNGs render, but panels show no data and PostgreSQL datasource health is HTTP 400 |

Items 186, 187 and 188 are now `CLOSED-ON-BRANCH-NOT-ON-MAIN` based on all three runtime jobs in
run 47579476983. Item 189 remains PARTIAL: an HTTP 200 PNG is not proof of useful dashboard
content when the panels are empty and PostgreSQL datasource health is HTTP 400.

Run metadata: PR head `810ae2a02e068de39038584e0acb6263d29b9903`; the PR-event workflow's
`GITHUB_SHA` embedded in the artifacts is merge ref `3242c51a0f1dce3549b4b750bb6aa84a26ffaa9a`.
The run is a branch/PR validation only, not a run on `main` or production.

## 5. What is explicitly not claimed

- No item is claimed merged to `main`: the delivery is a reviewable branch and pull request.
- No alert is claimed delivered to a real channel: 179 stays BLOCKED.
- Load, resource and collector-outage recovery have passing CI evidence on the PR branch; they are not production evidence.
- Item 189 remains PARTIAL because dashboard panels are empty and the PostgreSQL datasource probe is HTTP 400.
- Section 12 items 191, 193, 195, 196, 198, 200, 201 and 204 remain PARTIAL. The current 31-item
  accounting is 19 `CLOSED-ON-BRANCH-NOT-ON-MAIN`, 9 PARTIAL and 3 BLOCKED.
