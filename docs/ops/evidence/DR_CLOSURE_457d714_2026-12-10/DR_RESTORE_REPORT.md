# Disaster recovery report — real restore drills on SHA `457d714`

All drills ran on disposable Docker containers. Nothing touched Preview or Production.

## 1. Paired DB + attachment restore with SHA-256 equality (executed)

`bash tests/disaster-recovery-operational-acceptance.sh` → `DISASTER_RECOVERY_OPERATIONAL_ACCEPTANCE=PASS`

```
DR_ACCEPTANCE_PASS real Docker daemon and compose named volume contract
DR_ACCEPTANCE_PASS attachment hashes and files survive named-volume container recreation
DR_ACCEPTANCE_DB_SHA256_BEFORE 537cc5df1941917b6893be006596c0fa3272c3ee9db33d68692663da98c6f0be
DR_ACCEPTANCE_ATTACHMENT_SHA256_BEFORE a=0ef567934ea75c69b1ef2246baddd7a4d22831908e9634f8500e288b07912697 b=eb181dde80bc3887fc4e8842ec483526f18210f26d7157d235afa754fab5d6bd
DR_ACCEPTANCE_DB_SHA256_AFTER  537cc5df1941917b6893be006596c0fa3272c3ee9db33d68692663da98c6f0be
DR_ACCEPTANCE_PASS clean restore matches database fixture and every attachment SHA-256
DR_ACCEPTANCE_PASS wrong-key and checksum/authentication failures preserve active pointer and prior generation
DR_ACCEPTANCE_PASS real systemd service, checkpoint retention, watchdog alert and flock concurrency
```

- Real `pg_dump -Fc` of a fixture database + real named attachment volume, packed into one authenticated AES-256-GCM bundle (`fullBundleAuthenticated:true`).
- Restore ran from the bundle only; database fixture hash and both attachment hashes are byte-identical before/after.
- Negative path: wrong key and checksum failure leave the **previous** active pointer and generation intact.
- Scheduler contract: systemd service/timer, checkpoint retention, watchdog missed-run failure, alert delivery and `flock` concurrency all exercised (the watchdog failure lines in the log are the *expected* injected failure).

## 2. Full application recovery (executed)

`tests/self-hosted-local-acceptance.sh` → `[acceptance] PASS`

```
BACKUP_BUNDLE_OK 792513 bytes (sha256 d0906bb3…)
RESTORE_OK; database and attachment generation authenticated, staged, switched and health-checked
RESTORE_RTO_MILLISECONDS 26424
HEALTH_GATE_PASS (https://localhost:443/api/health, version 0.11.62, engine postgres)
previous database retained as opscore_before_20261210T065541_53659; previous attachment generation retained
```

The drill mutates the database **after** the backup and asserts the restored state contains the pre-backup sentinel and not the post-backup row — a restore, not just a successful upload.

## 3. Interruption / rollback boundaries (executed)

Three injected process-death points inside the restore protocol were resumed with `./install.sh --recover-restore`:

1. after the candidate DB was renamed to staging, before the previous DB was renamed back;
2. after the previous DB rename completed, journal still `ROLLING_BACK`;
3. immediately after the durable rollback intent, before any compensating rename.

Each boundary asserted `RESTORE_RECOVERY=PASS`, the pre-restore DB row and pre-restore attachment generation present, journal `NO_RESTORE_PENDING`, and zero staging/backup DB residue.

## 4. Restore after a failed upgrade (executed)

`raw/failed-upgrade-restore.log` (disposable PostgreSQL 18.7 at migration tip 084):

```
baseline canonical export sha256 = 9dbc3dfaf34d8dca4d6214b4a1885619be27b0684e352fab999d440be8b64278
backup dump sha256              = 2812bd083c29154655d6c40bc934489a4983408cde070debedb8cfe68aa629b0
failed upgrade injected         = partial 085 DDL + broken statement (table + row left behind, ledger still 084)
restore into isolated database  = RESTORE_MATCH=TRUE, failed_upgrade_table_absent=t
```

## 5. Backup consistency under concurrent writes (executed)

`raw/concurrent-backup.log`, `raw/concurrent-backup-inflight.log`:

| Snapshot taken | Restored batch 1 (50 000 rows, one transaction) | Restored batch 2 (committed after dump) |
|---|---|---|
| while batch 1 still in flight | 0 | 0 |
| after batch 1 committed | 50 000 | 0 |

No torn state in either case: an in-flight transaction is excluded entirely, a committed batch is present in full.
