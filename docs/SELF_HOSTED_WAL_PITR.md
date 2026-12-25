# Self-hosted WAL archive and point-in-time recovery

**Items 72–73 (Section 4).** Continuous archiving uses PostgreSQL native `archive_mode` / `restore_command`. OpsCore generates the configuration; it does not vendor pgBackRest or wal-g binaries.

## Enable

```bash
node backend/scripts/self-hosted-wal-archive-config.js write \
  --archive-dir /var/lib/opscore/wal-archive \
  --out /etc/postgresql/opscore-wal-archive.conf
```

Include the generated file from `postgresql.conf`, create the archive directory (`0700`), reload Postgres, and confirm files appear under the archive dir after `archive_timeout`.

## Base backup

Use `pg_basebackup` (or your chosen tool) against the same instance while WAL archiving is on. Store base backups separately from the WAL archive.

## Restore to a timestamp

1. Stop Postgres.  
2. Restore base backup into the data directory.  
3. Configure `restore_command` as emitted by the generator.  
4. Set `recovery_target_time` (or `recovery_target_name`).  
5. Create `recovery.signal` and start Postgres; wait until recovery completes.

## Boundary

This document plus the config generator and unit tests close the **engineering contract** for continuous archive/PITR on self-hosted. Production RPO/RTO numbers remain operator-measured in their environment.
