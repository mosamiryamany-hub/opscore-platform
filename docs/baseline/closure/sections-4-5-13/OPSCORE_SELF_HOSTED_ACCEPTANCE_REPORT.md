# OPSCORE SELF-HOSTED ACCEPTANCE

main SHA: a4ecd9a4551dd9fd61662ec81c1bfdd96834ebf5
Evidence head (PR #796): 922c5f41800cae4e7423c56b2880f86d0d5fc612
Measured at (UTC): 2026-12-10T07:58:47Z / 08:00:33Z
Environment: GitHub-hosted ubuntu-24.04 with real Docker and systemd (ISOLATED, not Production)

## Executed (containerized, isolated)
| Run | Workflow | Result | Artifacts |
|---|---|---|---|
| 48105913131 | S3-S5 PostgreSQL 18 and Self-hosted Closure | success | dispatcher-map-authenticated-postgis-e2e (3379028 B), signed-tenant-postgres-18-ci-coverage (3296 B) |
| 48105912334 | self-hosted-paired-offhost-acceptance | success | none emitted |
| 48105915418 | Self-hosted paired backup - live B2 acceptance | success | none emitted (B2 steps gated off) |

PostGIS/pgvector, migrations on a clean PostgreSQL 18 database, role separation and signed tenant context are covered by run 48105913131.

## NOT executed (real host required)
- Clean-machine install to health on a real host; host reboot persistence.
- Internal TLS chain, DNS/network failure behaviour, real resource limits and log rotation.
- Upgrade from a previous version, failed-upgrade rollback, restore after failed upgrade.
- Proof that no Neon/Vercel dependency is required in a real deployment.

## Blocker (exact)
Registered self-hosted runners: 0. Runner labels: none. Every real-host item needs a self-hosted runner with Docker and systemd, or an owner-provided host with credentials.

## Status
Containerized items: PARTIAL with the runs above. Real-host items: BLOCKED.
