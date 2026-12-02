# Phase 0 Evidence Matrix — 2026-11-30
Head at matrix creation: 579463562e6d2b56ae031f569575d2ada621e0bc (fix(ws03): A1 real compose secret boundary on resolved model #573)

| # | Claim / Item | Status | Evidence pointer |
|---|---|---|---|
| 1 | Source baseline at head 5794635 | Confirmed | git rev-parse HEAD (this branch, re-fetched origin/main) |
| 2 | Branch inventory complete (not 401-stale) | Confirmed | docs/ops/branch_inventory_2026-11-30.txt (paginated API, count captured in file) |
| 3 | Open-PR inventory (was reported 29) | Confirmed | docs/ops/open_prs_2026-11-30.txt (32 open incl. drafts at fetch time) |
| 4 | Migration files enumerated + sha256 | Confirmed | docs/ops/migration_inventory_2026-11-30.txt (77 files, 001→077) |
| 5 | Migration ledger FULL clean-run parity | Unverified | no fresh clean-DB apply on this exact head yet; self-hosted-compose-fresh-db-acceptance runs on main CI (run 46394507044 success at 5794635) — per-target-class parity on buyer DB still separate |
| 6 | Node constraint >=22.23.4 <23 | Confirmed | backend/package.json, mobile/package.json; CI pins 22.23.4 (opscore-ci.yml:254). Node 26 NOT adopted — deliberate, see matrix row 7 |
| 7 | Node.js 26 adoption | Unverified/blocked-by-design | runtime-version-gate + package engines pin 22; upgrading requires its own compat evidence cycle — not done this session |
| 8 | PostgreSQL 18 image (postgis+vector) | Confirmed | backend/docker-compose.self-hosted.yml (opscore-postgres:18-postgis-vector, built from backend/docker/postgres/Dockerfile) |
| 9 | Exact PG 18.7 patch pin | Unverified | image tag lacks 18.7 patch pin; source image digest not attested this session |
| 10 | Caddy 2.10.2 | Confirmed | backend/docker-compose.self-hosted.yml |
| 11 | Self-hosted compose fresh-DB acceptance green | Confirmed | OpsCore CI run 46394507044 job self-hosted-compose-fresh-db-acceptance=success @5794635 (main) |
| 12 | digital-twin-postgres-18-postgis-acceptance | Unverified→fixed-this-branch | job was branch-whitelisted (opscore-ci.yml if: head_ref in [...]) → skipped on most PRs; this branch removes the whitelist so it runs on every PR and main |
| 13 | PgBouncer 1.26.1 + transaction-pooling-with-RLS acceptance | Unverified | no PgBouncer service in compose; not added without measured need (user instruction) |
| 14 | pgBackRest + WAL archiving + independent PITR | Unverified | docs/self-hosted/RUNTIME_COMPOSE.md explicitly excludes; install.sh --backup is pg_dump -Fc + pg_restore --list verification only |
| 15 | Valkey / NATS JetStream / OpenBao / RustFS | Not added | no measured need shown; per owner instruction do not introduce without tests/cost validation |
| 16 | Planetiler/PMTiles/Martin + Nominatim/OSRM as qualified stack | Unverified | no acceptance jobs present |
| 17 | GIS 40k/250k/1M P50/P95/P99 benchmarks | Unverified | no seeded-volume benchmark workflow in repo |
| 18 | SBOM CycloneDX + Trivy/SLSA acceptance | Partially Confirmed | SBOM pipeline present (see release workflow); Trivy/SLSA integrated acceptance not evidenced this session |
| 19 | RLS/SECURITY DEFINER full behavioral sweep | Partially Confirmed | suites exist in backend/test (206 files) + isolated-postgres-rls-and-http-acceptance pass on PR #568 checks; full per-table/per-role matrix not freshly emitted at this head |
| 20 | Android production signed build / device tests | Blocked, needs owner | no signing key custody in sandbox; device farms not reachable |
| 21 | White-label per-tenant branding isolation | Unverified | work exists in open PRs (#567 draft); no merged acceptance evidence |
| 22 | Demo tenant A/B isolation + wipe guard | Unverified | seed/reset scripts exist; tenant-isolation acceptance for demo class not run at this head |
| 23 | Observability stack (Alloy/Prometheus/Grafana/Loki/Tempo) | Not added | no compose integration; not added without measured need |
| 24 | Release signing + attestation bound to commit | Partially Confirmed | secure-release cosign flow existed (earlier runs); not re-run at this head this session |

Rules: Confirmed = pointer above is from this session's live fetch/run. Unverified = evidence absent or stale; not claimed as done. Blocked = impossible from this sandbox (physical devices, key custody, legal docs, buyer servers).


---

## Rebinding to the current release head — c9b3a5cc (WS-01 item #11)

This matrix was authored against `579463562e6d2b56ae031f569575d2ada621e0bc` (run `46394507044`).
Rows below are the reconciliation of that state to the head of `main`:

| Affected row | Was (bound to) | Now (bound to) | Change |
|---|---|---|---|
| 1 Source baseline | 5794635 | c9b3a5cc | main advanced; no re-verification claimed here |
| 5 Migration ledger parity | Unverified | Unverified | still requires a clean-DB apply on this exact head |
| 11 Self-hosted compose fresh-DB | 46394507044 @5794635 | CI re-run on c9b3a5cc | see the check-run for `self-hosted-compose-fresh-db-acceptance` on this commit |
| 12 digital-twin-postgres-18-postgis | Unverified→fixed-this-branch | CI result on c9b3a5cc | see check-run |

**Honest scope:** this block rebinds the document to `c9b3a5cc21990997cfa89a1e8625bb0a1170d076`. It does **not** upgrade
any row from Unverified to Confirmed. Row 5 remains Unverified until a clean-DB apply
runs on this commit.
