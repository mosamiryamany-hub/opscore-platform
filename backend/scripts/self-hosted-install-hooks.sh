#!/usr/bin/env bash
# Loaded by install.sh after compose(), fail(), log(), validate_env() and health_gate().

service_was_running() {
  local SERVICE="$1"
  compose ps --status running --services 2>/dev/null | grep -Fxq "$SERVICE"
}
stop_writers() {
  local APP_STATE="$1" WORKER_STATE="$2"
  if [ "$APP_STATE" = "1" ]; then compose stop app >/dev/null; fi
  if [ "$WORKER_STATE" = "1" ]; then compose stop webhook-worker >/dev/null; fi
}
start_prior_writers() {
  local APP_STATE="$1" WORKER_STATE="$2"
  if [ "$APP_STATE" = "1" ]; then compose start app >/dev/null; fi
  if [ "$WORKER_STATE" = "1" ]; then compose start webhook-worker >/dev/null; fi
}
backup_bundle_locked() {
  local OUT="$1" DB="$2" TMP="$OUT.partial"
  rm -f "$TMP"
  umask 077
  if ! compose exec -T db pg_dump -U postgres -Fc -d "$DB" |
       compose run --rm --no-deps -T backup-tools node scripts/self-hosted-backup-bundle.js pack > "$TMP"; then
    rm -f "$TMP"
    fail "BACKUP_BUNDLE_FAILED: database or attachment snapshot did not complete; no recovery artifact was published"
  fi
  if [ ! -s "$TMP" ]; then
    rm -f "$TMP"
    fail "BACKUP_BUNDLE_EMPTY: refusing to publish an empty recovery artifact"
  fi
  chmod 600 "$TMP"
  mv "$TMP" "$OUT"
}
backup() (
  set -euo pipefail
  require_docker
  validate_env
  mkdir -p backups
  chmod 700 backups
  local APP_STATE=0 WORKER_STATE=0 DB STAMP FILE TMP
  service_was_running app && APP_STATE=1 || true
  service_was_running webhook-worker && WORKER_STATE=1 || true
  STAMP="$(date -u +%Y%m%dT%H%M%S%N)"
  FILE="backups/opscore-$STAMP.bundle.aesgcm"
  TMP="$FILE.partial"
  cleanup_backup() {
    local RC=$?
    trap - EXIT
    rm -f "$TMP"
    start_prior_writers "$APP_STATE" "$WORKER_STATE" || {
      printf '[install:FAIL] backup finished but one or more previously running services did not restart\n' >&2
      RC=1
    }
    exit "$RC"
  }
  trap cleanup_backup EXIT
  DB="$(configured_db)"
  stop_writers "$APP_STATE" "$WORKER_STATE"
  backup_bundle_locked "$FILE" "$DB"
  log "BACKUP_BUNDLE_OK $FILE ($(wc -c < "$FILE") encrypted bytes)"
  log "BACKUP_BUNDLE_FORMAT AES-256-GCM; database and attachment tree are authenticated together"
)
restore() (
  set -euo pipefail
  require_docker
  validate_env
  local FILE="$1" CONFIRM="$2" DB STAMP PREFIX STAGE_DB BACKUP_DB EXISTS
  local APP_STATE=0 WORKER_STATE=0 RESTORE_ACTIVE=0 DB_OLD_RENAMED=0 DB_NEW_RENAMED=0
  local PRE_RESTORE_FILE=""

  [ "$CONFIRM" = "--yes" ] || fail "restore replaces database and attachment contents. Re-run: ./install.sh --restore FILE.bundle.aesgcm --yes"
  [ -f "$FILE" ] || fail "restore bundle not found: $FILE"
  case "$FILE" in
    *.bundle.aesgcm) ;;
    *) fail "RESTORE_BUNDLE_FORMAT_REQUIRED: legacy plaintext .dump/.tar.gz pairs are not accepted by the encrypted recovery path" ;;
  esac

  DB="$(configured_db)"
  PREFIX="$(printf '%s' "$DB" | cut -c1-20)"
  STAMP="$(date -u +%Y%m%dT%H%M%S)"
  STAGE_DB="${PREFIX}_restore_${STAMP}_$$"
  BACKUP_DB="${PREFIX}_before_${STAMP}_$$"
  service_was_running app && APP_STATE=1 || true
  service_was_running webhook-worker && WORKER_STATE=1 || true

  cleanup_restore() {
    local RC=$?
    trap - EXIT
    if [ "$RESTORE_ACTIVE" = "1" ]; then
      local ROLLBACK_OK=1
      compose stop app >/dev/null 2>&1 || true
      if [ "$WORKER_STATE" = "1" ]; then compose stop webhook-worker >/dev/null 2>&1 || true; fi

      if [ "$DB_NEW_RENAMED" = "1" ]; then
        if compose exec -T db psql -U postgres -d postgres -v ON_ERROR_STOP=1 \
          -c "ALTER DATABASE \"$DB\" RENAME TO \"$STAGE_DB\";" >/dev/null; then
          DB_NEW_RENAMED=0
        else
          ROLLBACK_OK=0
        fi
      fi
      if [ "$DB_OLD_RENAMED" = "1" ] && [ "$ROLLBACK_OK" = "1" ]; then
        if compose exec -T db psql -U postgres -d postgres -v ON_ERROR_STOP=1 \
          -c "ALTER DATABASE \"$BACKUP_DB\" RENAME TO \"$DB\";" >/dev/null; then
          DB_OLD_RENAMED=0
        else
          ROLLBACK_OK=0
        fi
      fi
      if [ "$ROLLBACK_OK" = "1" ]; then
        compose exec -T db dropdb -U postgres "$STAGE_DB" >/dev/null 2>&1 || true
        if compose run --rm --no-deps -T backup-tools node scripts/self-hosted-storage-layout.js rollback >/dev/null; then
          log "RESTORE_ROLLBACK=PASS; previous database and previous attachment generation are active"
          RESTORE_ACTIVE=0
        else
          ROLLBACK_OK=0
        fi
      fi
      if [ "$ROLLBACK_OK" != "1" ]; then
        printf '[install:FAIL] RESTORE_ROLLBACK_FAILED; application remains stopped and restore journal is retained to block unsafe startup\n' >&2
        RC=1
      fi
    fi

    if [ "$RESTORE_ACTIVE" = "0" ]; then
      if [ "$APP_STATE" = "1" ] && ! service_was_running app; then
        compose start app >/dev/null 2>&1 || RC=1
      fi
      if [ "$WORKER_STATE" = "1" ] && ! service_was_running webhook-worker; then
        compose start webhook-worker >/dev/null 2>&1 || RC=1
      fi
    fi
    exit "$RC"
  }
  trap cleanup_restore EXIT

  RESTORE_ACTIVE=1
  stop_writers "$APP_STATE" "$WORKER_STATE"

  mkdir -p backups
  chmod 700 backups
  PRE_RESTORE_FILE="backups/opscore-pre-restore-$STAMP-$$.bundle.aesgcm"
  backup_bundle_locked "$PRE_RESTORE_FILE" "$DB"
  log "PRE_RESTORE_BUNDLE_OK $PRE_RESTORE_FILE"

  EXISTS="$(compose exec -T db psql -U postgres -d postgres -Atqc "SELECT 1 FROM pg_database WHERE datname IN ('$STAGE_DB','$BACKUP_DB')")"
  [ -z "$EXISTS" ] || fail "temporary restore/rollback database name already exists; retry"
  log "creating isolated staging database $STAGE_DB"
  compose exec -T db createdb -U postgres --template=template0 --owner=neondb_owner "$STAGE_DB"

  log "authenticating bundle and restoring its database stream into staging"
  if ! cat "$FILE" |
       compose run --rm --no-deps -T \
         -e "OPSC_RESTORE_DATABASE_NAME=$DB" \
         -e "OPSC_RESTORE_STAGING_DATABASE_NAME=$STAGE_DB" \
         -e "OPSC_RESTORE_PREVIOUS_DATABASE_NAME=$BACKUP_DB" \
         -e "OPSC_RESTORE_PREVIOUS_APP_RUNNING=$APP_STATE" \
         -e "OPSC_RESTORE_PREVIOUS_WEBHOOK_WORKER_RUNNING=$WORKER_STATE" \
         backup-tools node scripts/self-hosted-backup-bundle.js unpack |
       compose exec -T db pg_restore -U postgres -d "$STAGE_DB"; then
    fail "RESTORE_STAGING_FAILED: encrypted bundle authentication, attachment staging, or PostgreSQL staging restore failed"
  fi
  if ! compose exec -T db psql -U postgres -d "$STAGE_DB" -v ON_ERROR_STOP=1 \
       -c "SELECT current_database();" >/dev/null; then
    fail "RESTORE_STAGING_VALIDATION_FAILED: staging database could not be queried"
  fi

  compose exec -T db psql -U postgres -d postgres -v ON_ERROR_STOP=1 \
    -c "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname='$DB' AND pid<>pg_backend_pid();" >/dev/null
  compose exec -T db psql -U postgres -d postgres -v ON_ERROR_STOP=1 \
    -c "ALTER DATABASE \"$DB\" RENAME TO \"$BACKUP_DB\";" >/dev/null
  DB_OLD_RENAMED=1
  compose exec -T db psql -U postgres -d postgres -v ON_ERROR_STOP=1 \
    -c "ALTER DATABASE \"$STAGE_DB\" RENAME TO \"$DB\";" >/dev/null
  DB_NEW_RENAMED=1

  compose run --rm --no-deps -T backup-tools node scripts/self-hosted-storage-layout.js switch >/dev/null
  compose start app
  health_gate
  compose run --rm --no-deps -T backup-tools node scripts/self-hosted-storage-layout.js assert-ready >/dev/null
  compose run --rm --no-deps -T backup-tools node scripts/self-hosted-storage-layout.js finalize >/dev/null

  RESTORE_ACTIVE=0
  if [ "$WORKER_STATE" = "1" ]; then compose start webhook-worker; fi
  if [ "$APP_STATE" = "0" ]; then compose stop app >/dev/null; fi
  log "RESTORE_OK $FILE; database and attachment generation were authenticated, staged, switched and health-checked"
  log "previous database retained as $BACKUP_DB; previous attachment generation retained under .opscore/generations"
)
