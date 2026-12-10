# PITR report — SHA `457d714`

## Executed drill

`bash tests/self-hosted-wal-pitr-acceptance.sh` (PostgreSQL 18.7, disposable primary + disposable restore instance, native `archive_command`, no production connection).

```json
{
  "status": "PASS",
  "engine": "PostgreSQL",
  "primaryVersion": "18.7 (Debian 18.7-1.pgdg13+5)",
  "restoreVersion": "18.7 (Debian 18.7-1.pgdg13+5)",
  "walArchive": "PASS",
  "archivedSegment": "000000010000000000000005",
  "archivedBytes": 16777216,
  "recoveryTargetTime": "2026-12-10 06:50:46.040884+00",
  "simulatedIncidentTime": "2026-12-10 06:50:46.492792+00",
  "simulatedRpoMilliseconds": 452,
  "restoreRtoMilliseconds": 1570,
  "recoveryTargetAction": "promote",
  "baseBackup": "PASS",
  "restoredBeforeTargetMarker": 1,
  "excludedAfterTargetMarker": 0,
  "pointInTimeRecovery": "PASS",
  "productionRpoRto": "NOT_CERTIFIED"
}
```

Raw artifact: `raw/pitr-result.json`.

## What was proven

1. `wal_level=replica`, `archive_mode=on`, `archive_timeout=1s` with a native `archive_command` copied a real 16 MiB WAL segment to the archive directory.
2. A physical `pg_basebackup` was taken before the incident.
3. A marker row committed **before** the recovery target and another **after** it.
4. The isolated restore instance used `restore_command`, `recovery_target_time` and `recovery_target_action=promote`.
5. Result: the pre-target marker is present (1), the post-target marker is absent (0), and the instance promoted and answered queries.

## What was not proven

- WAL retention/durability on off-host storage (the archive directory was a local bind mount).
- Recovery across a **WAL gap** (a deliberately deleted segment) — not executed in this run.
- Provider (Neon) PITR — see `NEON_PREVIEW_REPORT.md`; item 206 stays blocked.
- Production RPO/RTO — explicitly `NOT_CERTIFIED`.
