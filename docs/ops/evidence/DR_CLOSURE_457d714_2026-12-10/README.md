# Backup / DR / Self-hosted / Neon execution evidence — 2026-12-10

**Source head:** `457d714a71c29e1f3e50d48996affae0dd207865` (branch `ops-closure-tasks`, identical to `main` at run time)
**Scope:** closure ledger sections 4 (backup/DR), 5 (self-hosted runtime) and 13 (hosted/Neon)
**Environment class:** `SANDBOX-LOCAL` — disposable Docker containers on the Base44 sandbox host (Docker 29.10.1, 4 vCPU, 7 GiB, PostgreSQL 18.7). **No Preview and no Production system was contacted or modified.**
**Rule applied:** no item is treated as closed from code or workflow presence alone. Every status below names the command that ran and the observed result.

## Reports

| File | Covers |
|---|---|
| [BACKUP_B2_REPORT.md](BACKUP_B2_REPORT.md) | backup cycle, checksums, readback, versioning/object-lock status, B2 gate |
| [DR_RESTORE_REPORT.md](DR_RESTORE_REPORT.md) | real restore drill, paired bundle, rollback boundaries, failure injection |
| [RPO_RTO_MEASUREMENTS.md](RPO_RTO_MEASUREMENTS.md) | measured restore/PITR timings and their limits |
| [SELF_HOSTED_INSTALL_UPGRADE_REPORT.md](SELF_HOSTED_INSTALL_UPGRADE_REPORT.md) | clean install, migrations, health, upgrade, restore after failed upgrade |
| [NEON_PREVIEW_REPORT.md](NEON_PREVIEW_REPORT.md) | `neondb_owner` bootstrap defect, fix, local proof, live-Neon gate |
| [PITR_REPORT.md](PITR_REPORT.md) | WAL archiving and timestamp-targeted recovery |
| [BLOCKERS_AND_APPROVALS.md](BLOCKERS_AND_APPROVALS.md) | what still needs owner credentials/approvals, named exactly |

## Raw artifacts

`raw/` holds the machine outputs referenced by the reports (`pitr-result.json`, `upgrade-path-acceptance.json`, `preview-role-migration-*.json`, `offhost-local-s3-protocol.json`, `dr-operational-acceptance-extract.log`, `self-hosted-local-acceptance-extract.log`, `failed-upgrade-restore.log`, `concurrent-backup*.log`, `disk-full-injection.log`). `SHA256SUMS.txt` pins their bytes.

## What this package does **not** prove

- It is not B2/provider evidence, not Preview evidence and not Production evidence.
- It does not certify production RPO/RTO (`productionRpoRto: NOT_CERTIFIED` is emitted by the drill itself).
- B2 object lock, bucket versioning and off-host readback were **not** re-executed on this SHA (see BLOCKERS).
- Neon live Preview API/branch operations were **not** executed (no `NEON_API_KEY` / `NEON_ORG_ID`).
