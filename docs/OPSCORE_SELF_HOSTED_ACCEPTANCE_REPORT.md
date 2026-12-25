# OPSCORE SELF-HOSTED ACCEPTANCE

main SHA: 8f3da4e9e07437199fa33ab35e1a03e4c579dd75
Measured (UTC): 2026-12-10T08:03:54Z
Environment class: ISOLATED (GitHub-hosted ubuntu-24.04, real Docker + systemd). No Production evidence.
Ledger: CLOSED 77 / PARTIAL 29 / OPEN 64 / BLOCKED 72 / TOTAL 242.
Section 4: 3 PARTIAL (61,62,63) + 29 BLOCKED. Section 5: 19 BLOCKED. Section 13: 13 CLOSED (HISTORICAL) + 2 BLOCKED.
Labels: PASS / FAIL / BLOCKED / NOT EXECUTED / SKIPPED / HISTORICAL EVIDENCE

Registered self-hosted runners: 0 (measured 2026-12-10T08:03:54Z). GitHub-hosted runs are not customer-host acceptance.

| Run | Workflow | Label |
|---|---|---|
| 48105913131 | S3-S5 PostgreSQL 18 and Self-hosted Closure | PASS |
| 48105912334 | self-hosted-paired-offhost-acceptance | PASS |
| 48105915418 | Self-hosted paired backup - live B2 | PASS, B2 steps SKIPPED |

Covered: PostgreSQL 18, PostGIS/pgvector, migrations on clean DB, role separation, signed tenant context.

Required on a real host, all NOT EXECUTED: clean install; services/secrets; reboot persistence; internal TLS; supported upgrade; failure injection during upgrade with rollback; DB+attachment restore after failed upgrade; no undeclared Neon/Vercel dependency; tenant isolation and RLS on host; performance and resource measurement; buyer runbook.

Blocker: no self-hosted runner and no owner host. Section 5 stays 19 BLOCKED.
