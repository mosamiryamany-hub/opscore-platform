# Team 2 — recovery, resilience and off-site operations (2026-12-12)

Branch: `closure/team-2-final-20261212`
Base: `main` = `8e64ebef8848aedcb958f9404bd4b5c172676e8b` (recorded before any work)
Scope audited: items **50–101**. Implementation priority: 64, 65, 66, 68–73, 77–81, 84, 89, 91, 92.

Nothing here is merged to `main`. The branch is handed to the integration coordinator.
A skipped assertion is never reported as a pass.

## What this branch changes in the product

1. **`/api/health` now answers 503 when the database probe fails** (`backend/src/server.js`).
   It answered `200` with `status: "degraded"`, so the container healthcheck, the reverse
   proxy and any uptime poll saw a healthy service while PostgreSQL was unreachable.
   The body shape is unchanged; only the status code is honest now.
   Pinned by `backend/test/team2_item89_health_fail_closed.test.js` (4 tests: degraded
   branch, healthy branch, healthcheck contract in the Dockerfile, readiness poll).

2. **A resilience drill in the self-hosted acceptance suite**
   (`tests/self-hosted-local-acceptance.sh`, `OPSC_ACCEPTANCE_RESILIENCE=1`, exposed as the
   `resilience` dispatch input on `self-hosted-local-acceptance.yml`). Scenarios:
   - **79 — backup abandoned mid-write.** The backup is run under a 64-block file-size
     limit, so the write fails part-way. Result: `rc=1`, **no `.partial` file, no published
     bundle**, the live database unchanged and the stack still healthy.
   - **89 — database outage.** With the `db` container stopped, `/api/health` must not answer
     200 and the app container must stay running (fail closed, not crash); when the database
     returns the app must recover on its own.
   - **65 — concurrent writes during backup** and **64 — hard interrupt during restore**
     are implemented but recorded as **skipped assertions** in this environment: the harness
     did not produce a bundle for the concurrent-write stage, so neither scenario ran and
     neither is claimed.

## Evidence runs

| Run | Branch head | Result |
|---|---|---|
| [48962957110](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/48962957110) | `8a5a218` | `success` — acceptance + host lifecycle + resilience drill: `[resilience] PARTIAL: 79 and 89 proven; 64/65 skipped` |
| [48954356820](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/48954356820) | `7ab7b04` (main) | `success` — clean install, health ×4, app recreate, db recreate, daemon-restart recovery, `CLEANUP_PASS` |
| [48959609662](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/48959609662) → [48962257075](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/48962257075) | earlier heads | failed iterations that produced the two defects fixed here (wrong `install.sh` working directory, and the 200-on-degraded health answer) |

## Item-by-item state for the priority list

| Item | State after this branch | Evidence / exact remaining input |
|---|---|---|
| 64 Host/power interrupt during restore | **BLOCKED** (not proven) | Scenario written; the harness produced no bundle in the concurrent-write stage, so the SIGKILL-mid-restore step did not run. Needs a working backup artifact in the same run. |
| 65 Concurrent writes during backup | **BLOCKED** (not proven) | Scenario written and skipped explicitly (`SKIPPED_ASSERTION=65_concurrent_writes`). |
| 66 Retain prior snapshot until verified | **BLOCKED** | Retention of the pre-restore database is asserted in the existing recovery scenarios; no new run on this branch. |
| 68 Off-site backup (B2) | **BLOCKED** — external | Needs an authorised B2 key + bucket with versioning and object lock. |
| 69 Immutable/WORM retention | **BLOCKED** — external | Needs the bucket to enforce object lock; cannot be proven without it. |
| 70 Retention schedule | **BLOCKED** | Policy work, no runtime proof on this branch. |
| 71 Automated schedule + alerts | **BLOCKED** | Needs a real scheduler host and an alert destination. |
| 72 WAL/PITR | **BLOCKED** | Assigned to Claude on `closure/team2-wal-pitr`; no result delivered yet. |
| 73 PITR to a point in time | **BLOCKED** | Same as 72. |
| 77 Full recovery drill in an isolated env | **BLOCKED** | The drill exists (install → backup → restore → health); a full RPO/RTO drill is item 78. |
| 78 Measure RPO/RTO | **BLOCKED** | Needs a measured drill with timestamps on an operator-like host. |
| 79 Disk full/network/cert during backup | **PARTIAL** | Proven: an abandoned backup fails closed, leaves no artifact, data intact (run 48962957110). Not proven: DNS/certificate failure during off-host upload. |
| 80 Restore app + business ops together | **BLOCKED** | Scenario exists but runs after the skipped stage; not proven on this branch. |
| 81 Document restore evidence | **BLOCKED** | This file is the beginning of that document, not the completed evidence pack. |
| 84 Host reboot persistence | **PARTIAL** | Restart policies verified and a Docker daemon restart recovered the stack with data (run 48954356820). A kernel reboot is explicitly **not** a Docker restart and is not claimed. |
| 89 Disk full/DNS/network/DB down | **PARTIAL** | Proven: database outage fails closed at 503 and recovers automatically; enabled by a real fix in `/api/health`. Not proven: DNS and network interruption. |
| 91 CPU/mem/disk/conn limits | **BLOCKED** | Assigned to Claude on `closure/team2-pool-limits`; no result delivered yet. |
| 92 Pooling + RLS + txn context | **PARTIAL** | Assigned to Claude on `closure/team2-pool-limits`; existing signed-context suites still pass on the base. |

## External inputs required, precisely

- B2 application key + bucket name with versioning and object lock enabled (68, 69), and a
  retention period the owner signs off (70).
- One operator-like host that can be rebooted (84) and one 24-hour window for an RPO/RTO
  drill with a defined alarm target (71, 78).
- A certificate and DNS failure mode the operator is willing to inject against a staging
  host (79, 89).

## What is not claimed

No item in 50–101 was closed to `CLOSED` by this branch. Two states moved from "blocked
because no host" to a measured PARTIAL, one product defect was fixed, and the two scenarios
that could not run are recorded as skipped rather than passed.
