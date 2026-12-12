# Team 1 post-merge evidence rebind — 2026-12-12

## Source and merge
- Repository: `mosamiryamany-hub/opscore-platform`
- PR #955: https://github.com/mosamiryamany-hub/opscore-platform/pull/955
- PR head tested: `7ab4be232dc3854aae81f132ed87152ee1c157eb`
- PR #955 squash merge / current `main`: `045fafc1fa64ea6b6414758b686ff50597f588f4`
- GitHub reports PR #955 closed and merged; comparison of `main` with the merge commit is identical (0 ahead / 0 behind).
- The PR was merged only after all applicable PR workflows completed successfully. `apply-preview-migrations`, Production Neon PITR probes, Neon Preview migration and deployment-only jobs were skipped by their environment/authorization conditions; they are not represented as passes.

## Item 41 — bounded acceptance
- Workflow: S3-S5 PostgreSQL 18 and Self-hosted Closure Acceptance, run `48980524334`.
- Job: `150652061331`, completed SUCCESS.
- PostgreSQL client tools: `pg_dump 18.7` and `pg_restore 18.7`.
- Migration 088 and 089 contract tests passed.
- All four financial amount columns were verified as NUMERIC after migration 088.
- Public FK index scan: `TEAM1_FINDING foreignKeysWithoutCoveringIndex=0`; live test marker `ITEM41_UNCOVERED_FKS=0`.
- Representative query-plan fixture: 1,000,000 rows, 1,000 predicate matches, plan root `Bitmap Heap Scan`, including `Bitmap Index Scan`.
- Artifact `team1-db-contract-48980524334`: ID `16619512062`, SHA-256 `e92e3deae1381345e253df9c3794221a545cf7135c637e5b2f46ff5427e09e90`.
- This proves repository migration and representative-volume query-plan acceptance. It does not prove a production workload plan/SLO on customer data. Ledger item 41 therefore remains PARTIAL.

## Items 53 and 54 — archive acceptance
- Workflow: Backup archive acceptance, run `48980524359`.
- Job: `150652061054`, completed SUCCESS.
- Item 53: simulated `pg_dump` exit 0 with invalid archive bytes; PostgreSQL 18 `pg_restore` rejected the invalid artifact; no final or temporary artifact was published. Log marker `ITEM53_PASS`.
- Item 54: genuine zero-table PostgreSQL database; custom archive size 893 bytes; `pg_restore --list` passed; restore succeeded; restored user-table count was zero. Log marker `ITEM54_PASS`.
- These tests ran on the PR #955 acceptance ref and the tested change set was merged into the current main commit above.

## Other passing PR acceptance
- OpsCore CI run `48980524456`: SUCCESS.
- CodeQL run `48980524365`: SUCCESS.
- Closure Security and Observability Gates run `48980524304`: SUCCESS.
- Disaster Recovery Operational Acceptance run `48980524340`, job `150652061497`: SUCCESS.
- Combined GIS and Contact Center PostgreSQL 18 Acceptance run `48980524314`: SUCCESS.
- Vercel/source verification run `48980524405`: SUCCESS; production deploy itself was skipped by PR/environment policy.
- Off-host S3 protocol acceptance run `48980524317`: SUCCESS, but this was protocol/local acceptance and does not prove a real B2 paired-bundle cycle or WORM mutation.
- PostgreSQL disposable Docker restore drill reported `RESTORE_OK`, rollback recovery PASS, and `RESTORE_RTO_MILLISECONDS 21327`. This is a disposable CI RTO observation, not production RTO certification.

## Explicitly not closed by this evidence
- Item 50: Genspark source `d71b1235` still lacks a full commit SHA or resolvable PR URL.
- Item 55: no independently retained pre-change production archive supplied.
- Item 64: no physical host/power interruption drill.
- Item 65: no actual PostgreSQL `pg_dump` snapshot-consistency test under concurrent live database writes.
- Items 68/69: no current authorized B2 paired-bundle write/readback and WORM/Object Lock proof on this run.
- Items 70/71: CI timer/retention/watchdog tests do not establish durable production scheduling and external alert delivery.
- Items 72/73: no actual WAL shipping plus point-in-time restore on a designated environment.
- Item 75: no named primary/alternate custodians and dual-control key recovery exercise.
- Item 78: no approved production RPO/RTO measurement.
- Item 79: disk-full, network-loss and certificate-failure injection still need complete acceptance.
- Item 80: full application plus business-process restoration is not established by DB/attachment restore alone.

No production database, B2 bucket, Object Lock policy, or key custody configuration was changed in this acceptance.
