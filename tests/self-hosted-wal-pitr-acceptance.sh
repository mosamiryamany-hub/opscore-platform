#!/usr/bin/env bash
# Real PostgreSQL 18 WAL archive + point-in-time recovery drill.
# Uses disposable Docker containers and never connects to a production database.
set -euo pipefail

IMAGE="${OPSC_WAL_PITR_POSTGRES_IMAGE:-postgres:18}"
RUN_ID="${GITHUB_RUN_ID:-$$}"
PRIMARY="opscore-wal-pitr-primary-${RUN_ID}"
RESTORE="opscore-wal-pitr-restore-${RUN_ID}"
TMP="$(mktemp -d)"
PASSWORD="$(openssl rand -hex 24)"
ARCHIVE_SEGMENT=""
TARGET_TIME=""
INCIDENT_TIME=""
SIMULATED_RPO_MS=0
RESTORE_RTO_MS=0
PRIMARY_VERSION=""
RESTORE_VERSION=""
RESULT_FILE="${OPSC_WAL_PITR_RESULT_FILE:-$PWD/SELF_HOSTED_WAL_PITR_RESULT.json}"

cleanup() {
  local status="$?"
  trap - EXIT
  docker rm -f "$RESTORE" "$PRIMARY" >/dev/null 2>&1 || true
  if [ -d "$TMP" ]; then
    docker run --rm --user 0 -v "$TMP:/cleanup" --entrypoint sh "$IMAGE" -c 'chmod -R a+rwX /cleanup' >/dev/null 2>&1 || true
    rm -rf "$TMP"
  fi
  exit "$status"
}
trap cleanup EXIT

command -v docker >/dev/null 2>&1 || { echo "DOCKER_REQUIRED" >&2; exit 2; }
command -v openssl >/dev/null 2>&1 || { echo "OPENSSL_REQUIRED" >&2; exit 2; }

mkdir -p "$TMP/wal" "$TMP/base"
chmod 0777 "$TMP/wal" "$TMP/base"

echo "[wal-pitr] start isolated PostgreSQL 18 primary with native WAL archiving"
docker run -d --name "$PRIMARY" \
  -e "POSTGRES_PASSWORD=$PASSWORD" \
  -e POSTGRES_DB=opscore \
  -v "$TMP/wal:/wal" \
  -v "$TMP/base:/backup" \
  "$IMAGE" \
  -c wal_level=replica \
  -c archive_mode=on \
  -c archive_timeout=1s \
  -c max_wal_senders=4 \
  -c "archive_command=test ! -f /wal/%f && cp %p /wal/%f" >/dev/null

psql_primary() {
  docker exec -e "PGPASSWORD=$PASSWORD" "$PRIMARY" \
    psql -h 127.0.0.1 -U postgres -d opscore -v ON_ERROR_STOP=1 "$@"
}

ready=0
for _attempt in $(seq 1 60); do
  if docker exec "$PRIMARY" pg_isready -U postgres -d opscore >/dev/null 2>&1; then
    ready=1
    break
  fi
  sleep 1
done
[ "$ready" = "1" ] || { docker logs "$PRIMARY" >&2; echo "WAL_PITR_PRIMARY_NOT_READY" >&2; exit 1; }

echo "[wal-pitr] create pre-backup marker and take physical base backup"
psql_primary -c "CREATE TABLE public.wal_pitr_probe (id integer PRIMARY KEY, marker text NOT NULL); INSERT INTO public.wal_pitr_probe VALUES (1, 'before-base-backup');" >/dev/null

docker exec -e "PGPASSWORD=$PASSWORD" "$PRIMARY" \
  pg_basebackup -h 127.0.0.1 -U postgres -D /backup -Fp -Xs -P

test -s "$TMP/base/PG_VERSION" || { echo "WAL_PITR_BASE_BACKUP_MISSING" >&2; exit 1; }
PRIMARY_VERSION="$(psql_primary -Atqc "SELECT current_setting('server_version')")"

echo "[wal-pitr] capture recovery target, commit a later marker, and force WAL archive"
TARGET_TIME="$(psql_primary -Atqc "SELECT to_char(clock_timestamp() AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS.US') || '+00'")"
sleep 0.25
psql_primary -c "INSERT INTO public.wal_pitr_probe VALUES (2, 'after-recovery-target');" >/dev/null
INCIDENT_TIME="$(psql_primary -Atqc "SELECT to_char(clock_timestamp() AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS.US') || '+00'")"
TARGET_EPOCH_MS="$(date -u -d "$TARGET_TIME" +%s%3N)"
INCIDENT_EPOCH_MS="$(date -u -d "$INCIDENT_TIME" +%s%3N)"
SIMULATED_RPO_MS=$((INCIDENT_EPOCH_MS - TARGET_EPOCH_MS))
[ "$SIMULATED_RPO_MS" -ge 250 ] || { echo "WAL_PITR_SIMULATED_RPO_TOO_SMALL" >&2; exit 1; }
ARCHIVE_SEGMENT="$(psql_primary -Atqc "SELECT pg_walfile_name(pg_current_wal_lsn())")"
psql_primary -Atqc "SELECT pg_switch_wal()" >/dev/null

archived=0
for _attempt in $(seq 1 60); do
  if docker exec "$PRIMARY" sh -c "test -s /wal/$ARCHIVE_SEGMENT" >/dev/null 2>&1; then
    archived=1
    break
  fi
  sleep 1
done
[ "$archived" = "1" ] || {
  docker exec "$PRIMARY" psql -U postgres -d postgres -Atqc "SELECT * FROM pg_stat_archiver" >&2 || true
  docker logs "$PRIMARY" >&2
  echo "WAL_PITR_REQUIRED_SEGMENT_NOT_ARCHIVED" >&2
  exit 1
}

ARCHIVED_BYTES="$(docker exec "$PRIMARY" sh -c "wc -c < /wal/$ARCHIVE_SEGMENT" | tr -d ' ')"
[ "$ARCHIVED_BYTES" -gt 0 ] || { echo "WAL_PITR_ARCHIVE_EMPTY" >&2; exit 1; }

echo "[wal-pitr] stop primary and configure timestamp-targeted recovery on isolated copy"
RECOVERY_CONFIG="$(printf "\\n# OpsCore disposable WAL PITR acceptance\\nrestore_command = 'cp /wal/%%f %%p'\\nrecovery_target_time = '%s'\\nrecovery_target_action = 'promote'\\n" "$TARGET_TIME")"
printf '%s' "$RECOVERY_CONFIG" | docker exec -u 0 -i "$PRIMARY" sh -c 'cat >> /backup/postgresql.auto.conf && touch /backup/recovery.signal && chown -R postgres:postgres /backup'
docker stop "$PRIMARY" >/dev/null
RESTORE_STARTED_EPOCH_MS="$(date -u +%s%3N)"
docker run -d --name "$RESTORE" \
  -e "POSTGRES_PASSWORD=$PASSWORD" \
  -e PGDATA=/var/lib/postgresql/data \
  -v "$TMP/base:/var/lib/postgresql/data" \
  -v "$TMP/wal:/wal:ro" \
  "$IMAGE" >/dev/null

psql_restore() {
  docker exec "$RESTORE" psql -U postgres -d opscore -v ON_ERROR_STOP=1 "$@"
}

recovered=0
for _attempt in $(seq 1 90); do
  if docker exec "$RESTORE" pg_isready -U postgres -d opscore >/dev/null 2>&1; then
    in_recovery="$(docker exec "$RESTORE" psql -U postgres -d opscore -Atqc "SELECT pg_is_in_recovery()" 2>/dev/null || true)"
    if [ "$in_recovery" = "f" ]; then
      recovered=1
      break
    fi
  fi
  if [ "$(docker inspect "$RESTORE" --format '{{.State.Running}}' 2>/dev/null || true)" != "true" ]; then
    docker logs "$RESTORE" >&2 || true
    echo "WAL_PITR_RESTORE_CONTAINER_EXITED" >&2
    exit 1
  fi
  sleep 1
done

[ "$recovered" = "1" ] || {
  docker logs "$RESTORE" >&2
  echo "WAL_PITR_RECOVERY_DID_NOT_PROMOTE" >&2
  exit 1
}
RESTORE_COMPLETED_EPOCH_MS="$(date -u +%s%3N)"
RESTORE_RTO_MS=$((RESTORE_COMPLETED_EPOCH_MS - RESTORE_STARTED_EPOCH_MS))

BEFORE_COUNT="$(psql_restore -Atqc "SELECT count(*) FROM public.wal_pitr_probe WHERE id=1 AND marker='before-base-backup'")"
AFTER_COUNT="$(psql_restore -Atqc "SELECT count(*) FROM public.wal_pitr_probe WHERE id=2 AND marker='after-recovery-target'")"
RESTORE_VERSION="$(psql_restore -Atqc "SELECT current_setting('server_version')")"
[ "$BEFORE_COUNT" = "1" ] || { docker logs "$RESTORE" >&2; echo "WAL_PITR_BASE_MARKER_MISSING" >&2; exit 1; }
[ "$AFTER_COUNT" = "0" ] || { docker logs "$RESTORE" >&2; echo "WAL_PITR_TARGET_INCLUSIVE_BOUNDARY_WRONG" >&2; exit 1; }

node - "$RESULT_FILE" "$TARGET_TIME" "$ARCHIVE_SEGMENT" "$ARCHIVED_BYTES" "$PRIMARY_VERSION" "$RESTORE_VERSION" "$BEFORE_COUNT" "$AFTER_COUNT" "$INCIDENT_TIME" "$SIMULATED_RPO_MS" "$RESTORE_RTO_MS" <<'NODE'
const fs = require("node:fs");
const [file, targetTime, segment, bytes, primaryVersion, restoreVersion, beforeMarker, afterMarker, incidentTime, simulatedRpoMs, restoreRtoMs] = process.argv.slice(2);
const result = {
  schemaVersion: "opscore.self-hosted-wal-pitr.v1",
  status: "PASS",
  engine: "PostgreSQL",
  primaryVersion,
  restoreVersion,
  walArchive: "PASS",
  archivedSegment: segment,
  archivedBytes: Number(bytes),
  recoveryTargetTime: targetTime,
  simulatedIncidentTime: incidentTime,
  simulatedRpoMilliseconds: Number(simulatedRpoMs),
  restoreRtoMilliseconds: Number(restoreRtoMs),
  recoveryTargetAction: "promote",
  baseBackup: "PASS",
  restoredBeforeTargetMarker: Number(beforeMarker),
  excludedAfterTargetMarker: Number(afterMarker),
  pointInTimeRecovery: "PASS",
  productionRpoRto: "NOT_CERTIFIED"
};
fs.writeFileSync(file, JSON.stringify(result, null, 2) + "\n", { mode: 0o600 });
process.stdout.write(JSON.stringify(result) + "\n");
NODE
