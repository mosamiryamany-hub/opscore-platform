# Measured RPO / RTO — SHA `457d714`

All numbers are from disposable local runs. They are engineering measurements, **not** production certification.

| Measurement | Value | Source |
|---|---|---|
| PITR simulated RPO | **452 ms** (`simulatedRpoMilliseconds`) | `raw/pitr-result.json` |
| PITR restore RTO | **1 570 ms** (`restoreRtoMilliseconds`) | `raw/pitr-result.json` |
| Full application restore RTO (backup → authenticated → staged → switched → health gate) | **26 424 ms** | `raw/self-hosted-local-acceptance-extract.log` |
| Backup creation time (same run) | ~19 s from install start | `[install:19s] BACKUP_BUNDLE_OK` |
| Production RPO/RTO certification | **NOT_CERTIFIED** | emitted by the drill itself |

## What the numbers mean

- **RPO** in the PITR drill is the distance between the recovery target timestamp and the simulated incident commit; the restored instance contained the marker committed before the target and excluded the marker committed after it.
- **RTO** for PITR is the wall time from starting the isolated restore container to a promoted, queryable instance.
- **RTO** for the application restore includes staging, authentication, database rename, attachment generation switch and the post-restore health gate.

## What they do not mean

- No WAL retention window is guaranteed by these numbers; a real RPO depends on `archive_command` latency and off-host WAL storage, neither of which was exercised against a provider.
- No buyer hardware, no Production database size, no network hop to object storage is included.
