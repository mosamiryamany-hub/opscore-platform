# SECTIONS 4 / 5 / 13 - EVIDENCE MATRIX

main SHA: a4ecd9a4551dd9fd61662ec81c1bfdd96834ebf5
Evidence head: 922c5f41800cae4e7423c56b2880f86d0d5fc612 (PR #796)
Measured at (UTC): 2026-12-10T08:00:33Z

## Ledger position at measurement
| Section | Items | CLOSED | PARTIAL | OPEN | BLOCKED |
|---|---|---|---|---|---|
| 4 - Backup / B2 / DR | 32 | 0 | 0 | 0 | 32 |
| 5 - Self-hosted | 19 | 0 | 0 | 0 | 19 |
| 13 - Neon / PITR | 15 | 13 | 0 | 0 | 2 |
| Total | 66 | 13 | 0 | 0 | 53 |

Repository-wide: 242 items = 77 CLOSED, 26 PARTIAL, 64 OPEN, 75 BLOCKED.

## Evidence added this cycle
| Run | Workflow | Conclusion | Covers |
|---|---|---|---|
| 48105912307 | Disaster Recovery Operational Acceptance | success | Docker + systemd paired restore, rollback, source-level contracts |
| 48105913131 | S3-S5 PostgreSQL 18 and Self-hosted Closure | success | PostgreSQL 18, PostGIS/pgvector, signed tenant context |
| 48105912334 | self-hosted-paired-offhost-acceptance | success | off-host protocol acceptance (local S3-compatible) |
| 48105915418 | Self-hosted paired backup - live B2 | success | gated: B2 write steps not executed |

## Status changes applied to the ledger
Only three items change, all BLOCKED -> PARTIAL, all on run 48105912307 evidence: atomic restore protocol, attachment-swap rollback, db-swap-failure ordering. No item was moved to CLOSED.

## Why the 53 remaining items stay blocked
- 32 section-4 items need an authorized B2 cycle (versioning, Object Lock, retention, readback, off-host restore) or RPO/RTO measurement.
- 19 section-5 items need a real host or a self-hosted runner; registered runners = 0.
- 2 section-13 blocked items need a Neon API credential.

## Preview vs Production
Every run above is ISOLATED / GitHub-hosted. No Production evidence exists for this head and none is claimed.
