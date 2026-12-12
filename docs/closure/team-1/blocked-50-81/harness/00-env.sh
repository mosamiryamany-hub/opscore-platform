#!/usr/bin/env bash
# Reproducible lab environment for closure items 50-81 (Team 1).
# Nothing here touches production: both clusters are local, TLS-only, throwaway.
set -u
export PATH=/usr/lib/postgresql/18/bin:$PATH
LAB=${LAB:-$HOME/lab}
export LAB
export PGCA=$LAB/tls/ca.crt
export PGSRC="postgresql://neondb_owner:$(cat "$LAB/pg/.superpass")@127.0.0.1:5432/opscore_http_acceptance?sslmode=verify-full&sslrootcert=$PGCA"
export PGDST="postgresql://neondb_owner:$(cat "$LAB/pg/.superpass")@127.0.0.1:5433/restore_target?sslmode=verify-full&sslrootcert=$PGCA"
export OPSC_BACKUP_ENCRYPTION_KEY="$(cat "$LAB/keys/backup.key")"
export OPSC_BACKUP_DIR=$LAB/backups
export OPSC_BACKUP_RETENTION_DAYS=${OPSC_BACKUP_RETENTION_DAYS:-7}
export OPSC_BACKUP_STATE_FILE=$LAB/backups/state.json
export OPSC_BACKUP_DATABASE_URL="$PGSRC"
export NODE_ENV=production PGSSLMODE=verify-full PGSSLROOTCERT=$PGCA
