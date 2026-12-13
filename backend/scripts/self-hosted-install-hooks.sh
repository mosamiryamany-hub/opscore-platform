#!/usr/bin/env bash
# Loaded by install.sh after compose(), fail(), log(), validate_env() and health_gate().

tenant_context_signing_values() {
  local JSON_CONFIG
  JSON_CONFIG="$(env_value OPSC_TENANT_CONTEXT_KEY_JSON)"
  if [ -n "$JSON_CONFIG" ]; then
    printf '%s' "$JSON_CONFIG" | node -e '
      let input = "";
      process.stdin.setEncoding("utf8");
      process.stdin.on("data", chunk => { input += chunk; });
      process.stdin.on("end", () => {
        try {
          const value = JSON.parse(input);
          const key = String(value && value.secret_hex || "");
          const kid = String(value && value.key_id || "");
          if (!/^[a-fA-F0-9]{64}$/.test(key) || !/^[A-Za-z0-9._-]{1,64}$/.test(kid)) process.exit(1);
          process.stdout.write(key + "\t" + kid + "\n");
        } catch { process.exit(1); }
      });
    '
  else
    printf '%s\t%s\n' "$(env_value OPSC_TENANT_CONTEXT_HMAC_KEY)" "$(env_value OPSC_TENANT_CONTEXT_KEY_ID)"
  fi
}

provision_tenant_context_key() {
  local VALUES KEY KID DBNAME
  VALUES="$(tenant_context_signing_values)" || {
    printf '[install:FAIL] TENANT_CONTEXT_SIGNING_CONFIG_INVALID\n' >&2
    return 1
  }
  IFS=maintenance_lock() {
  local LOCK_FILE="/run/lock/opscore-maintenance.lock"
  mkdir -p "$(dirname "$LOCK_FILE")"
  [ ! -L "$LOCK_FILE" ] || fail "maintenance lock path is a symlink"
  exec 8>"$LOCK_FILE"
  flock -n 8 || fail "another backup, restore, recovery or wipe operation already owns the maintenance lock"
}

service_was_running() {
  local SERVICE="$1"
  compose ps --status running --services 2>/dev/null | grep -Fxq "$SERVICE"
}
stop_writers() {
  local APP_STATE="$1" WORKER_STATE="$2"
  if [ "$WORKER_STATE" = "1" ]; then compose stop -t 60 webhook-worker >/dev/null; fi
  if [ "$APP_STATE" = "1" ]; then compose stop -t 60 app >/dev/null; fi
}
start_prior_writers() {
  local APP_STATE="$1" WORKER_STATE="$2"
  if [ "$APP_STATE" = "1" ]; then
    compose start app >/dev/null || return 1
    if ! ready_gate; then
      compose stop app >/dev/null 2>&1 || true
      return 1
    fi
  else
    compose stop app >/dev/null 2>&1 || true
  fi
  if [ "$WORKER_STATE" = "1" ]; then
    compose start webhook-worker >/dev/null || return 1
  else
    compose stop webhook-worker >/dev/null 2>&1 || true
  fi
}
restore_database_rollback() {
  local DB="$1" STAGE_DB="$2" BACKUP_DB="$3"
  local DB_STATE CURRENT_EXISTS STAGE_EXISTS BACKUP_EXISTS
  for NAME in "$DB" "$STAGE_DB" "$BACKUP_DB"; do
    [[ "$NAME" =~ ^[A-Za-z_][A-Za-z0-9_]{0,62}$ ]] || fail "RESTORE_ROLLBACK_DATABASE_IDENTITY_INVALID"
  done
  [ "$DB" != "$STAGE_DB" ] && [ "$DB" != "$BACKUP_DB" ] && [ "$STAGE_DB" != "$BACKUP_DB" ] ||
    fail "RESTORE_ROLLBACK_DATABASE_NAMES_NOT_DISTINCT"

  DB_STATE="$(compose exec -T db psql -U postgres -d postgres -At -F '|' -v ON_ERROR_STOP=1 -c "SELECT EXISTS(SELECT 1 FROM pg_database WHERE datname='$DB'), EXISTS(SELECT 1 FROM pg_database WHERE datname='$STAGE_DB'), EXISTS(SELECT 1 FROM pg_database WHERE datname='$BACKUP_DB');")"
  IFS='|' read -r CURRENT_EXISTS STAGE_EXISTS BACKUP_EXISTS <<< "$DB_STATE"
  for VALUE in "$CURRENT_EXISTS" "$STAGE_EXISTS" "$BACKUP_EXISTS"; do
    [[ "$VALUE" = "t" || "$VALUE" = "f" ]] || fail "RESTORE_ROLLBACK_DATABASE_CATALOG_UNREADABLE"
  done

  if [ "$BACKUP_EXISTS" = "t" ]; then
    # With the previous DB retained under BACKUP_DB, a current DB (if present)
    # can only be the candidate. Move it back to the deterministic staging name
    # before restoring the previous database. This makes every DDL boundary
    # restartable without generating a new quarantine name on each retry.
    if [ "$CURRENT_EXISTS" = "t" ]; then
      [ "$STAGE_EXISTS" = "f" ] || fail "RESTORE_ROLLBACK_DATABASE_STATE_AMBIGUOUS"
      compose exec -T db psql -U postgres -d postgres -v ON_ERROR_STOP=1 \
        -c "ALTER DATABASE \"$DB\" RENAME TO \"$STAGE_DB\";" >/dev/null
      CURRENT_EXISTS=f
      STAGE_EXISTS=t
    fi
    compose exec -T db psql -U postgres -d postgres -v ON_ERROR_STOP=1 \
      -c "ALTER DATABASE \"$BACKUP_DB\" RENAME TO \"$DB\";" >/dev/null
    CURRENT_EXISTS=t
    BACKUP_EXISTS=f
  fi

  [ "$CURRENT_EXISTS" = "t" ] || fail "RESTORE_ROLLBACK_PREVIOUS_DATABASE_UNAVAILABLE"
  if [ "$STAGE_EXISTS" = "t" ]; then
    # The stage name is owned by this journal and cannot be an unrelated
    # pre-existing DB (the restore path checks for collisions before creation).
    compose exec -T db dropdb -U postgres "$STAGE_DB" >/dev/null
  fi
  DB_STATE="$(compose exec -T db psql -U postgres -d postgres -At -F '|' -v ON_ERROR_STOP=1 -c "SELECT EXISTS(SELECT 1 FROM pg_database WHERE datname='$DB'), EXISTS(SELECT 1 FROM pg_database WHERE datname='$STAGE_DB'), EXISTS(SELECT 1 FROM pg_database WHERE datname='$BACKUP_DB');")"
  IFS='|' read -r CURRENT_EXISTS STAGE_EXISTS BACKUP_EXISTS <<< "$DB_STATE"
  [ "$CURRENT_EXISTS" = "t" ] && [ "$STAGE_EXISTS" = "f" ] && [ "$BACKUP_EXISTS" = "f" ] ||
    fail "RESTORE_ROLLBACK_DATABASE_POSTCONDITION_FAILED"
}
backup_bundle_locked() {
  local OUT="$1" DB="$2" TMP
  TMP="${OUT}.partial"
  compose build backup-tools >/dev/null
  rm -f "$TMP"
  umask 077
  if ! compose exec -T db pg_dump -U postgres -Fc -d "$DB" |
       compose run --rm --no-deps -T -e "OPSC_OFFHOST_ARTIFACT_NAME=$(basename "$OUT")" backup-tools node scripts/self-hosted-offhost-backup.js pack > "$TMP"; then
    rm -f "$TMP"
    fail "BACKUP_BUNDLE_FAILED: database/attachment snapshot or required off-host upload/readback did not complete; no recovery artifact was published"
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
  maintenance_lock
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

restore_prior_services() {
  local APP_STATE="$1" WORKER_STATE="$2"
  compose start app >/dev/null || return 1
  if ! ready_gate; then
    compose stop app >/dev/null 2>&1 || true
    return 1
  fi
  if [ "$APP_STATE" = "0" ]; then compose stop app >/dev/null || return 1; fi
  if [ "$WORKER_STATE" = "1" ]; then
    compose start webhook-worker >/dev/null || return 1
  else
    compose stop webhook-worker >/dev/null 2>&1 || true
  fi
}

recover_restore() (
  set -euo pipefail
  maintenance_lock
  require_docker
  validate_env
  local INFO PHASE DB STAGE_DB BACKUP_DB PREVIOUS_GENERATION TARGET_GENERATION ACTIVE_GENERATION APP_STATE WORKER_STATE DB_STATE CURRENT_EXISTS STAGE_EXISTS BACKUP_EXISTS
  compose build backup-tools >/dev/null
  INFO="$(compose run --rm --no-deps -T backup-tools node scripts/self-hosted-storage-layout.js recover-info)"
  if [ "$INFO" = "NO_RESTORE_PENDING" ]; then
    log "RESTORE_RECOVERY=NO_PENDING_JOURNAL"
    exit 0
  fi
  IFS=$'\t' read -r PHASE DB STAGE_DB BACKUP_DB PREVIOUS_GENERATION TARGET_GENERATION ACTIVE_GENERATION APP_STATE WORKER_STATE <<< "$INFO"
  case "$PHASE" in PREPARED|SWITCHED|ROLLING_BACK) ;; *) fail "RESTORE_RECOVERY_JOURNAL_PHASE_INVALID" ;; esac
  for NAME in "$DB" "$STAGE_DB" "$BACKUP_DB"; do
    [[ "$NAME" =~ ^[A-Za-z_][A-Za-z0-9_]{0,62}$ ]] || fail "RESTORE_RECOVERY_DATABASE_IDENTITY_INVALID"
  done
  [ "$DB" = "$(configured_db)" ] || fail "RESTORE_RECOVERY_DATABASE_DOES_NOT_MATCH_CONFIGURED_TARGET"
  [[ "$APP_STATE" = "0" || "$APP_STATE" = "1" ]] || fail "RESTORE_RECOVERY_APP_STATE_INVALID"
  [[ "$WORKER_STATE" = "0" || "$WORKER_STATE" = "1" ]] || fail "RESTORE_RECOVERY_WORKER_STATE_INVALID"
  [ "$DB" != "$STAGE_DB" ] && [ "$DB" != "$BACKUP_DB" ] && [ "$STAGE_DB" != "$BACKUP_DB" ] ||
    fail "RESTORE_RECOVERY_DATABASE_NAMES_NOT_DISTINCT"
  if [ "$ACTIVE_GENERATION" != "$PREVIOUS_GENERATION" ] && [ "$ACTIVE_GENERATION" != "$TARGET_GENERATION" ]; then
    fail "RESTORE_RECOVERY_ACTIVE_GENERATION_UNEXPECTED"
  fi
  compose stop app >/dev/null 2>&1 || true
  compose stop webhook-worker >/dev/null 2>&1 || true

  if [ "$PHASE" = "SWITCHED" ]; then
    DB_STATE="$(compose exec -T db psql -U postgres -d postgres -At -F '|' -v ON_ERROR_STOP=1 -c "SELECT EXISTS(SELECT 1 FROM pg_database WHERE datname='$DB'), EXISTS(SELECT 1 FROM pg_database WHERE datname='$STAGE_DB'), EXISTS(SELECT 1 FROM pg_database WHERE datname='$BACKUP_DB');")"
    IFS='|' read -r CURRENT_EXISTS STAGE_EXISTS BACKUP_EXISTS <<< "$DB_STATE"
    [ "$CURRENT_EXISTS" = "t" ] && [ "$BACKUP_EXISTS" = "t" ] && [ "$STAGE_EXISTS" = "f" ] ||
      fail "RESTORE_RECOVERY_SWITCHED_DATABASE_STATE_AMBIGUOUS"
    [ "$ACTIVE_GENERATION" = "$TARGET_GENERATION" ] || fail "RESTORE_RECOVERY_SWITCHED_POINTER_MISMATCH"
    # SWITCHED is the durable paired-resource selection point. Preserve it because
    # the candidate pair may already have served successful requests.
    if ! compose start app; then fail "RESTORE_RECOVERY_SWITCHED_APP_START_FAILED; journal and both generations retained"; fi
    if ! ready_gate; then
      compose stop app >/dev/null 2>&1 || true
      fail "RESTORE_RECOVERY_SWITCHED_HEALTH_FAILED; candidate and previous resources remain retained"
    fi
    compose run --rm --no-deps -T backup-tools node scripts/self-hosted-storage-layout.js assert-ready >/dev/null
    compose run --rm --no-deps -T backup-tools node scripts/self-hosted-storage-layout.js finalize >/dev/null
    if [ "$APP_STATE" = "0" ]; then compose stop app >/dev/null; fi
    if [ "$WORKER_STATE" = "1" ]; then compose start webhook-worker; else compose stop webhook-worker >/dev/null 2>&1 || true; fi
    log "RESTORE_RECOVERY=FINALIZED; switched database and attachment generation retained"
    exit 0
  fi

  if [ "$PHASE" = "PREPARED" ]; then
    # Persist intent before the first compensating DB operation. If this command
    # dies during DDL, the next recovery resumes the ROLLING_BACK state.
    compose run --rm --no-deps -T backup-tools node scripts/self-hosted-storage-layout.js mark-rollback >/dev/null
  fi
  restore_database_rollback "$DB" "$STAGE_DB" "$BACKUP_DB"
  compose run --rm --no-deps -T backup-tools node scripts/self-hosted-storage-layout.js rollback >/dev/null
  if ! restore_prior_services "$APP_STATE" "$WORKER_STATE"; then
    compose stop app >/dev/null 2>&1 || true
    compose stop webhook-worker >/dev/null 2>&1 || true
    fail "RESTORE_RECOVERY_ROLLBACK_HEALTH_FAILED; previous resource pair is restored and services remain stopped"
  fi
  log "RESTORE_RECOVERY=PASS; previous database and attachment generation are active"
)

restore() (
  set -euo pipefail
  maintenance_lock
  require_docker
  validate_env
  local FILE="$1" CONFIRM="$2" DB STAMP PREFIX STAGE_DB BACKUP_DB EXISTS
  local APP_STATE=0 WORKER_STATE=0 RESTORE_ACTIVE=0 JOURNAL_INFO=""
  local PRE_RESTORE_FILE="" REMOTE_LOCATOR="" REMOTE_FILE="" REMOTE_TMP="" REMOTE_STAMP=""
  local RESTORE_START_EPOCH_MS
  RESTORE_START_EPOCH_MS="$(date -u +%s%3N)"
  [ "$CONFIRM" = "--yes" ] || fail "restore replaces database and attachment contents. Re-run: ./install.sh --restore FILE.bundle.aesgcm --yes or ./install.sh --restore s3://bucket/key --yes"

  case "$FILE" in
    s3://*)
      REMOTE_LOCATOR="$FILE"
      mkdir -p backups
      chmod 700 backups
      REMOTE_STAMP="$(date -u +%Y%m%dT%H%M%S%N)"
      REMOTE_FILE="backups/opscore-remote-restore-${REMOTE_STAMP}-${BASHPID}.bundle.aesgcm"
      REMOTE_TMP="${REMOTE_FILE}.partial"
      compose build backup-tools >/dev/null
      rm -f "$REMOTE_TMP"
      if ! compose run --rm --no-deps -T backup-tools node scripts/self-hosted-offhost-backup.js download "$REMOTE_LOCATOR" > "$REMOTE_TMP"; then
        rm -f "$REMOTE_TMP"
        fail "OFFHOST_RESTORE_DOWNLOAD_FAILED: remote bundle was not downloaded and verified; no restore was started"
      fi
      if [ ! -s "$REMOTE_TMP" ]; then
        rm -f "$REMOTE_TMP"
        fail "OFFHOST_RESTORE_DOWNLOAD_EMPTY: refusing to restore an empty remote artifact"
      fi
      chmod 600 "$REMOTE_TMP"
      mv "$REMOTE_TMP" "$REMOTE_FILE"
      FILE="$REMOTE_FILE"
      log "OFFHOST_RESTORE_ARTIFACT_VERIFIED $REMOTE_LOCATOR -> $FILE"
      ;;
    *)
      [ -f "$FILE" ] || fail "restore bundle not found: $FILE"
      ;;
  esac
  case "$FILE" in
    *.bundle.aesgcm) ;;
    *) fail "RESTORE_BUNDLE_FORMAT_REQUIRED: legacy plaintext .dump/.tar.gz pairs are not accepted by the encrypted recovery path" ;;
  esac

  DB="$(configured_db)"
  PREFIX="$(printf '%s' "$DB" | cut -c1-20)"
  STAMP="$(date -u +%Y%m%dT%H%M%S)"
  STAGE_DB="${PREFIX}_restore_${STAMP}_${BASHPID}"
  BACKUP_DB="${PREFIX}_before_${STAMP}_${BASHPID}"
  compose build backup-tools >/dev/null
  JOURNAL_INFO="$(compose run --rm --no-deps -T backup-tools node scripts/self-hosted-storage-layout.js recover-info)"
  [ "$JOURNAL_INFO" = "NO_RESTORE_PENDING" ] ||
    fail "RESTORE_RECOVERY_REQUIRED: run ./install.sh --recover-restore before starting another restore"
  service_was_running app && APP_STATE=1 || true
  service_was_running webhook-worker && WORKER_STATE=1 || true

  cleanup_restore() {
    local RC=$?
    trap - EXIT
    if [ "$RESTORE_ACTIVE" = "1" ]; then
      local INFO="" PHASE="" ROLLBACK_OK=1 STAGE_EXISTS=""
      compose stop app >/dev/null 2>&1 || true
      compose stop webhook-worker >/dev/null 2>&1 || true
      INFO="$(compose run --rm --no-deps -T backup-tools node scripts/self-hosted-storage-layout.js recover-info 2>/dev/null)" || ROLLBACK_OK=0

      if [ "$ROLLBACK_OK" = "1" ] && [ "$INFO" = "NO_RESTORE_PENDING" ]; then
        # No journal means the paired operation crossed its durable commit point.
        # Before that point, a bundle failure may have left only the staging DB.
        STAGE_EXISTS="$(compose exec -T db psql -U postgres -d postgres -Atqc "SELECT 1 FROM pg_database WHERE datname='$STAGE_DB'")" || ROLLBACK_OK=0
        if [ "$ROLLBACK_OK" = "1" ] && [ "$STAGE_EXISTS" = "1" ]; then
          compose exec -T db dropdb -U postgres "$STAGE_DB" >/dev/null || ROLLBACK_OK=0
        fi
        if [ "$ROLLBACK_OK" = "1" ]; then RESTORE_ACTIVE=0; log "RESTORE_NO_PENDING_JOURNAL=true"; fi
      elif [ "$ROLLBACK_OK" = "1" ]; then
        IFS=$'\t' read -r PHASE _ <<< "$INFO"
        case "$PHASE" in
          PREPARED|SWITCHED)
            compose run --rm --no-deps -T backup-tools node scripts/self-hosted-storage-layout.js mark-rollback >/dev/null || ROLLBACK_OK=0
            ;;
          ROLLING_BACK) ;;
          *) ROLLBACK_OK=0 ;;
        esac
        if [ "$ROLLBACK_OK" = "1" ]; then
          if restore_database_rollback "$DB" "$STAGE_DB" "$BACKUP_DB"; then
            if compose run --rm --no-deps -T backup-tools node scripts/self-hosted-storage-layout.js rollback >/dev/null; then
              log "RESTORE_ROLLBACK=PASS; previous database and previous attachment generation are active"
              RESTORE_ACTIVE=0
            else ROLLBACK_OK=0; fi
          else ROLLBACK_OK=0; fi
        fi
      fi

      if [ "$ROLLBACK_OK" != "1" ]; then
        printf '[install:FAIL] RESTORE_ROLLBACK_FAILED; application and webhook worker remain stopped; the recovery journal is retained\n' >&2
        RC=1
      elif [ "$RESTORE_ACTIVE" = "0" ]; then
        if ! restore_prior_services "$APP_STATE" "$WORKER_STATE"; then
          compose stop app >/dev/null 2>&1 || true
          compose stop webhook-worker >/dev/null 2>&1 || true
          printf '[install:FAIL] previous resource pair is restored but service health/start validation failed\n' >&2
          RC=1
        fi
      fi
    fi
    exit "$RC"
  }
  trap cleanup_restore EXIT

  RESTORE_ACTIVE=1
  stop_writers "$APP_STATE" "$WORKER_STATE"
  mkdir -p backups
  chmod 700 backups
  PRE_RESTORE_FILE="backups/opscore-$STAMP-pre-restore-${BASHPID}.bundle.aesgcm"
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

  # Paired-attachment contract (#564): the staged attachment generation must be
  # verified before the database is renamed. ATTACHMENT_ARCHIVE_MISSING and
  # ATTACHMENT_VOLUME_UNVERIFIED come from the verifier; this hook fails closed
  # with ATTACHMENT_RESTORE_FAILED so a database-only restore can never proceed.
  if ! compose run --rm --no-deps -T backup-tools \
       node scripts/self-hosted-backup-bundle.js attachments-verify >/dev/null; then
    fail "ATTACHMENT_RESTORE_FAILED: staged attachment generation was not verified before the database switch"
  fi
  log "ATTACHMENT_GENERATION_VERIFIED"

  compose exec -T db psql -U postgres -d postgres -v ON_ERROR_STOP=1 \
    -c "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname='$DB' AND pid<>pg_backend_pid();" >/dev/null
  compose exec -T db psql -U postgres -d postgres -v ON_ERROR_STOP=1 \
    -c "ALTER DATABASE \"$DB\" RENAME TO \"$BACKUP_DB\";" >/dev/null
  compose exec -T db psql -U postgres -d postgres -v ON_ERROR_STOP=1 \
    -c "ALTER DATABASE \"$STAGE_DB\" RENAME TO \"$DB\";" >/dev/null

  compose run --rm --no-deps -T backup-tools node scripts/self-hosted-storage-layout.js switch >/dev/null
  compose start app
  ready_gate
  compose run --rm --no-deps -T backup-tools node scripts/self-hosted-storage-layout.js assert-ready >/dev/null
  compose run --rm --no-deps -T backup-tools node scripts/self-hosted-storage-layout.js finalize >/dev/null

  RESTORE_ACTIVE=0
  if [ "$WORKER_STATE" = "1" ]; then compose start webhook-worker; fi
  if [ "$WORKER_STATE" = "0" ]; then compose stop webhook-worker >/dev/null 2>&1 || true; fi
  if [ "$APP_STATE" = "0" ]; then compose stop app >/dev/null; fi
  log "RESTORE_OK $FILE; database and attachment generation were authenticated, staged, switched and health-checked"
  RESTORE_END_EPOCH_MS="$(date -u +%s%3N)"
  if [[ "$RESTORE_END_EPOCH_MS" =~ ^[0-9]+$ && "$RESTORE_START_EPOCH_MS" =~ ^[0-9]+$ ]] &&
     [ "$RESTORE_END_EPOCH_MS" -ge "$RESTORE_START_EPOCH_MS" ]; then
    log "RESTORE_RTO_MILLISECONDS $(( RESTORE_END_EPOCH_MS - RESTORE_START_EPOCH_MS ))"
  else
    log "RESTORE_RTO_UNAVAILABLE wall_clock_anomaly=true; restore completed successfully"
  fi
  log "previous database retained as $BACKUP_DB; previous attachment generation retained under .opscore/generations"
)
\t' read -r KEY KID <<< "$VALUES"
  DBNAME="$(env_value POSTGRES_DB)"
  [ -n "$DBNAME" ] || DBNAME=opscore
  [[ "$KEY" =~ ^[a-fA-F0-9]{64}$ ]] || { printf '[install:FAIL] TENANT_CONTEXT_KEY_INVALID\n' >&2; return 1; }
  [[ "$KID" =~ ^[A-Za-z0-9._-]{1,64}$ ]] || { printf '[install:FAIL] TENANT_CONTEXT_KEY_ID_INVALID\n' >&2; return 1; }
  [[ "$DBNAME" =~ ^[A-Za-z0-9_]{1,63}$ ]] || { printf '[install:FAIL] POSTGRES_DB_INVALID\n' >&2; return 1; }
  # Secret material is sent to psql on stdin only; never place it in argv or logs.
  if ! printf "INSERT INTO opscore_security.context_hmac_keys(key_id,secret,enabled,not_before,not_after) VALUES ('%s', decode('%s','hex'), true, now() - interval '1 minute', NULL) ON CONFLICT (key_id) DO UPDATE SET secret = EXCLUDED.secret, enabled = true, not_before = EXCLUDED.not_before, not_after = NULL;\n" "$KID" "$KEY" \
      | compose exec -T db psql -q -X -v ON_ERROR_STOP=1 -U postgres -d "$DBNAME" >/dev/null; then
    printf '[install:FAIL] TENANT_CONTEXT_KEY_PROVISION_FAILED\n' >&2
    return 1
  fi
  log "TENANT_CONTEXT_KEY_PROVISIONED key_id=$KID"
}

ready_gate() {
  provision_tenant_context_key || return 1
  health_gate
}

maintenance_lock() {
  local LOCK_FILE="/run/lock/opscore-maintenance.lock"
  mkdir -p "$(dirname "$LOCK_FILE")"
  [ ! -L "$LOCK_FILE" ] || fail "maintenance lock path is a symlink"
  exec 8>"$LOCK_FILE"
  flock -n 8 || fail "another backup, restore, recovery or wipe operation already owns the maintenance lock"
}

service_was_running() {
  local SERVICE="$1"
  compose ps --status running --services 2>/dev/null | grep -Fxq "$SERVICE"
}
stop_writers() {
  local APP_STATE="$1" WORKER_STATE="$2"
  if [ "$WORKER_STATE" = "1" ]; then compose stop -t 60 webhook-worker >/dev/null; fi
  if [ "$APP_STATE" = "1" ]; then compose stop -t 60 app >/dev/null; fi
}
start_prior_writers() {
  local APP_STATE="$1" WORKER_STATE="$2"
  if [ "$APP_STATE" = "1" ]; then
    compose start app >/dev/null || return 1
    if ! ready_gate; then
      compose stop app >/dev/null 2>&1 || true
      return 1
    fi
  else
    compose stop app >/dev/null 2>&1 || true
  fi
  if [ "$WORKER_STATE" = "1" ]; then
    compose start webhook-worker >/dev/null || return 1
  else
    compose stop webhook-worker >/dev/null 2>&1 || true
  fi
}
restore_database_rollback() {
  local DB="$1" STAGE_DB="$2" BACKUP_DB="$3"
  local DB_STATE CURRENT_EXISTS STAGE_EXISTS BACKUP_EXISTS
  for NAME in "$DB" "$STAGE_DB" "$BACKUP_DB"; do
    [[ "$NAME" =~ ^[A-Za-z_][A-Za-z0-9_]{0,62}$ ]] || fail "RESTORE_ROLLBACK_DATABASE_IDENTITY_INVALID"
  done
  [ "$DB" != "$STAGE_DB" ] && [ "$DB" != "$BACKUP_DB" ] && [ "$STAGE_DB" != "$BACKUP_DB" ] ||
    fail "RESTORE_ROLLBACK_DATABASE_NAMES_NOT_DISTINCT"

  DB_STATE="$(compose exec -T db psql -U postgres -d postgres -At -F '|' -v ON_ERROR_STOP=1 -c "SELECT EXISTS(SELECT 1 FROM pg_database WHERE datname='$DB'), EXISTS(SELECT 1 FROM pg_database WHERE datname='$STAGE_DB'), EXISTS(SELECT 1 FROM pg_database WHERE datname='$BACKUP_DB');")"
  IFS='|' read -r CURRENT_EXISTS STAGE_EXISTS BACKUP_EXISTS <<< "$DB_STATE"
  for VALUE in "$CURRENT_EXISTS" "$STAGE_EXISTS" "$BACKUP_EXISTS"; do
    [[ "$VALUE" = "t" || "$VALUE" = "f" ]] || fail "RESTORE_ROLLBACK_DATABASE_CATALOG_UNREADABLE"
  done

  if [ "$BACKUP_EXISTS" = "t" ]; then
    # With the previous DB retained under BACKUP_DB, a current DB (if present)
    # can only be the candidate. Move it back to the deterministic staging name
    # before restoring the previous database. This makes every DDL boundary
    # restartable without generating a new quarantine name on each retry.
    if [ "$CURRENT_EXISTS" = "t" ]; then
      [ "$STAGE_EXISTS" = "f" ] || fail "RESTORE_ROLLBACK_DATABASE_STATE_AMBIGUOUS"
      compose exec -T db psql -U postgres -d postgres -v ON_ERROR_STOP=1 \
        -c "ALTER DATABASE \"$DB\" RENAME TO \"$STAGE_DB\";" >/dev/null
      CURRENT_EXISTS=f
      STAGE_EXISTS=t
    fi
    compose exec -T db psql -U postgres -d postgres -v ON_ERROR_STOP=1 \
      -c "ALTER DATABASE \"$BACKUP_DB\" RENAME TO \"$DB\";" >/dev/null
    CURRENT_EXISTS=t
    BACKUP_EXISTS=f
  fi

  [ "$CURRENT_EXISTS" = "t" ] || fail "RESTORE_ROLLBACK_PREVIOUS_DATABASE_UNAVAILABLE"
  if [ "$STAGE_EXISTS" = "t" ]; then
    # The stage name is owned by this journal and cannot be an unrelated
    # pre-existing DB (the restore path checks for collisions before creation).
    compose exec -T db dropdb -U postgres "$STAGE_DB" >/dev/null
  fi
  DB_STATE="$(compose exec -T db psql -U postgres -d postgres -At -F '|' -v ON_ERROR_STOP=1 -c "SELECT EXISTS(SELECT 1 FROM pg_database WHERE datname='$DB'), EXISTS(SELECT 1 FROM pg_database WHERE datname='$STAGE_DB'), EXISTS(SELECT 1 FROM pg_database WHERE datname='$BACKUP_DB');")"
  IFS='|' read -r CURRENT_EXISTS STAGE_EXISTS BACKUP_EXISTS <<< "$DB_STATE"
  [ "$CURRENT_EXISTS" = "t" ] && [ "$STAGE_EXISTS" = "f" ] && [ "$BACKUP_EXISTS" = "f" ] ||
    fail "RESTORE_ROLLBACK_DATABASE_POSTCONDITION_FAILED"
}
backup_bundle_locked() {
  local OUT="$1" DB="$2" TMP
  TMP="${OUT}.partial"
  compose build backup-tools >/dev/null
  rm -f "$TMP"
  umask 077
  if ! compose exec -T db pg_dump -U postgres -Fc -d "$DB" |
       compose run --rm --no-deps -T -e "OPSC_OFFHOST_ARTIFACT_NAME=$(basename "$OUT")" backup-tools node scripts/self-hosted-offhost-backup.js pack > "$TMP"; then
    rm -f "$TMP"
    fail "BACKUP_BUNDLE_FAILED: database/attachment snapshot or required off-host upload/readback did not complete; no recovery artifact was published"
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
  maintenance_lock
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

restore_prior_services() {
  local APP_STATE="$1" WORKER_STATE="$2"
  compose start app >/dev/null || return 1
  if ! ready_gate; then
    compose stop app >/dev/null 2>&1 || true
    return 1
  fi
  if [ "$APP_STATE" = "0" ]; then compose stop app >/dev/null || return 1; fi
  if [ "$WORKER_STATE" = "1" ]; then
    compose start webhook-worker >/dev/null || return 1
  else
    compose stop webhook-worker >/dev/null 2>&1 || true
  fi
}

recover_restore() (
  set -euo pipefail
  maintenance_lock
  require_docker
  validate_env
  local INFO PHASE DB STAGE_DB BACKUP_DB PREVIOUS_GENERATION TARGET_GENERATION ACTIVE_GENERATION APP_STATE WORKER_STATE DB_STATE CURRENT_EXISTS STAGE_EXISTS BACKUP_EXISTS
  compose build backup-tools >/dev/null
  INFO="$(compose run --rm --no-deps -T backup-tools node scripts/self-hosted-storage-layout.js recover-info)"
  if [ "$INFO" = "NO_RESTORE_PENDING" ]; then
    log "RESTORE_RECOVERY=NO_PENDING_JOURNAL"
    exit 0
  fi
  IFS=$'\t' read -r PHASE DB STAGE_DB BACKUP_DB PREVIOUS_GENERATION TARGET_GENERATION ACTIVE_GENERATION APP_STATE WORKER_STATE <<< "$INFO"
  case "$PHASE" in PREPARED|SWITCHED|ROLLING_BACK) ;; *) fail "RESTORE_RECOVERY_JOURNAL_PHASE_INVALID" ;; esac
  for NAME in "$DB" "$STAGE_DB" "$BACKUP_DB"; do
    [[ "$NAME" =~ ^[A-Za-z_][A-Za-z0-9_]{0,62}$ ]] || fail "RESTORE_RECOVERY_DATABASE_IDENTITY_INVALID"
  done
  [ "$DB" = "$(configured_db)" ] || fail "RESTORE_RECOVERY_DATABASE_DOES_NOT_MATCH_CONFIGURED_TARGET"
  [[ "$APP_STATE" = "0" || "$APP_STATE" = "1" ]] || fail "RESTORE_RECOVERY_APP_STATE_INVALID"
  [[ "$WORKER_STATE" = "0" || "$WORKER_STATE" = "1" ]] || fail "RESTORE_RECOVERY_WORKER_STATE_INVALID"
  [ "$DB" != "$STAGE_DB" ] && [ "$DB" != "$BACKUP_DB" ] && [ "$STAGE_DB" != "$BACKUP_DB" ] ||
    fail "RESTORE_RECOVERY_DATABASE_NAMES_NOT_DISTINCT"
  if [ "$ACTIVE_GENERATION" != "$PREVIOUS_GENERATION" ] && [ "$ACTIVE_GENERATION" != "$TARGET_GENERATION" ]; then
    fail "RESTORE_RECOVERY_ACTIVE_GENERATION_UNEXPECTED"
  fi
  compose stop app >/dev/null 2>&1 || true
  compose stop webhook-worker >/dev/null 2>&1 || true

  if [ "$PHASE" = "SWITCHED" ]; then
    DB_STATE="$(compose exec -T db psql -U postgres -d postgres -At -F '|' -v ON_ERROR_STOP=1 -c "SELECT EXISTS(SELECT 1 FROM pg_database WHERE datname='$DB'), EXISTS(SELECT 1 FROM pg_database WHERE datname='$STAGE_DB'), EXISTS(SELECT 1 FROM pg_database WHERE datname='$BACKUP_DB');")"
    IFS='|' read -r CURRENT_EXISTS STAGE_EXISTS BACKUP_EXISTS <<< "$DB_STATE"
    [ "$CURRENT_EXISTS" = "t" ] && [ "$BACKUP_EXISTS" = "t" ] && [ "$STAGE_EXISTS" = "f" ] ||
      fail "RESTORE_RECOVERY_SWITCHED_DATABASE_STATE_AMBIGUOUS"
    [ "$ACTIVE_GENERATION" = "$TARGET_GENERATION" ] || fail "RESTORE_RECOVERY_SWITCHED_POINTER_MISMATCH"
    # SWITCHED is the durable paired-resource selection point. Preserve it because
    # the candidate pair may already have served successful requests.
    if ! compose start app; then fail "RESTORE_RECOVERY_SWITCHED_APP_START_FAILED; journal and both generations retained"; fi
    if ! ready_gate; then
      compose stop app >/dev/null 2>&1 || true
      fail "RESTORE_RECOVERY_SWITCHED_HEALTH_FAILED; candidate and previous resources remain retained"
    fi
    compose run --rm --no-deps -T backup-tools node scripts/self-hosted-storage-layout.js assert-ready >/dev/null
    compose run --rm --no-deps -T backup-tools node scripts/self-hosted-storage-layout.js finalize >/dev/null
    if [ "$APP_STATE" = "0" ]; then compose stop app >/dev/null; fi
    if [ "$WORKER_STATE" = "1" ]; then compose start webhook-worker; else compose stop webhook-worker >/dev/null 2>&1 || true; fi
    log "RESTORE_RECOVERY=FINALIZED; switched database and attachment generation retained"
    exit 0
  fi

  if [ "$PHASE" = "PREPARED" ]; then
    # Persist intent before the first compensating DB operation. If this command
    # dies during DDL, the next recovery resumes the ROLLING_BACK state.
    compose run --rm --no-deps -T backup-tools node scripts/self-hosted-storage-layout.js mark-rollback >/dev/null
  fi
  restore_database_rollback "$DB" "$STAGE_DB" "$BACKUP_DB"
  compose run --rm --no-deps -T backup-tools node scripts/self-hosted-storage-layout.js rollback >/dev/null
  if ! restore_prior_services "$APP_STATE" "$WORKER_STATE"; then
    compose stop app >/dev/null 2>&1 || true
    compose stop webhook-worker >/dev/null 2>&1 || true
    fail "RESTORE_RECOVERY_ROLLBACK_HEALTH_FAILED; previous resource pair is restored and services remain stopped"
  fi
  log "RESTORE_RECOVERY=PASS; previous database and attachment generation are active"
)

restore() (
  set -euo pipefail
  maintenance_lock
  require_docker
  validate_env
  local FILE="$1" CONFIRM="$2" DB STAMP PREFIX STAGE_DB BACKUP_DB EXISTS
  local APP_STATE=0 WORKER_STATE=0 RESTORE_ACTIVE=0 JOURNAL_INFO=""
  local PRE_RESTORE_FILE="" REMOTE_LOCATOR="" REMOTE_FILE="" REMOTE_TMP="" REMOTE_STAMP=""
  local RESTORE_START_EPOCH_MS
  RESTORE_START_EPOCH_MS="$(date -u +%s%3N)"
  [ "$CONFIRM" = "--yes" ] || fail "restore replaces database and attachment contents. Re-run: ./install.sh --restore FILE.bundle.aesgcm --yes or ./install.sh --restore s3://bucket/key --yes"

  case "$FILE" in
    s3://*)
      REMOTE_LOCATOR="$FILE"
      mkdir -p backups
      chmod 700 backups
      REMOTE_STAMP="$(date -u +%Y%m%dT%H%M%S%N)"
      REMOTE_FILE="backups/opscore-remote-restore-${REMOTE_STAMP}-${BASHPID}.bundle.aesgcm"
      REMOTE_TMP="${REMOTE_FILE}.partial"
      compose build backup-tools >/dev/null
      rm -f "$REMOTE_TMP"
      if ! compose run --rm --no-deps -T backup-tools node scripts/self-hosted-offhost-backup.js download "$REMOTE_LOCATOR" > "$REMOTE_TMP"; then
        rm -f "$REMOTE_TMP"
        fail "OFFHOST_RESTORE_DOWNLOAD_FAILED: remote bundle was not downloaded and verified; no restore was started"
      fi
      if [ ! -s "$REMOTE_TMP" ]; then
        rm -f "$REMOTE_TMP"
        fail "OFFHOST_RESTORE_DOWNLOAD_EMPTY: refusing to restore an empty remote artifact"
      fi
      chmod 600 "$REMOTE_TMP"
      mv "$REMOTE_TMP" "$REMOTE_FILE"
      FILE="$REMOTE_FILE"
      log "OFFHOST_RESTORE_ARTIFACT_VERIFIED $REMOTE_LOCATOR -> $FILE"
      ;;
    *)
      [ -f "$FILE" ] || fail "restore bundle not found: $FILE"
      ;;
  esac
  case "$FILE" in
    *.bundle.aesgcm) ;;
    *) fail "RESTORE_BUNDLE_FORMAT_REQUIRED: legacy plaintext .dump/.tar.gz pairs are not accepted by the encrypted recovery path" ;;
  esac

  DB="$(configured_db)"
  PREFIX="$(printf '%s' "$DB" | cut -c1-20)"
  STAMP="$(date -u +%Y%m%dT%H%M%S)"
  STAGE_DB="${PREFIX}_restore_${STAMP}_${BASHPID}"
  BACKUP_DB="${PREFIX}_before_${STAMP}_${BASHPID}"
  compose build backup-tools >/dev/null
  JOURNAL_INFO="$(compose run --rm --no-deps -T backup-tools node scripts/self-hosted-storage-layout.js recover-info)"
  [ "$JOURNAL_INFO" = "NO_RESTORE_PENDING" ] ||
    fail "RESTORE_RECOVERY_REQUIRED: run ./install.sh --recover-restore before starting another restore"
  service_was_running app && APP_STATE=1 || true
  service_was_running webhook-worker && WORKER_STATE=1 || true

  cleanup_restore() {
    local RC=$?
    trap - EXIT
    if [ "$RESTORE_ACTIVE" = "1" ]; then
      local INFO="" PHASE="" ROLLBACK_OK=1 STAGE_EXISTS=""
      compose stop app >/dev/null 2>&1 || true
      compose stop webhook-worker >/dev/null 2>&1 || true
      INFO="$(compose run --rm --no-deps -T backup-tools node scripts/self-hosted-storage-layout.js recover-info 2>/dev/null)" || ROLLBACK_OK=0

      if [ "$ROLLBACK_OK" = "1" ] && [ "$INFO" = "NO_RESTORE_PENDING" ]; then
        # No journal means the paired operation crossed its durable commit point.
        # Before that point, a bundle failure may have left only the staging DB.
        STAGE_EXISTS="$(compose exec -T db psql -U postgres -d postgres -Atqc "SELECT 1 FROM pg_database WHERE datname='$STAGE_DB'")" || ROLLBACK_OK=0
        if [ "$ROLLBACK_OK" = "1" ] && [ "$STAGE_EXISTS" = "1" ]; then
          compose exec -T db dropdb -U postgres "$STAGE_DB" >/dev/null || ROLLBACK_OK=0
        fi
        if [ "$ROLLBACK_OK" = "1" ]; then RESTORE_ACTIVE=0; log "RESTORE_NO_PENDING_JOURNAL=true"; fi
      elif [ "$ROLLBACK_OK" = "1" ]; then
        IFS=$'\t' read -r PHASE _ <<< "$INFO"
        case "$PHASE" in
          PREPARED|SWITCHED)
            compose run --rm --no-deps -T backup-tools node scripts/self-hosted-storage-layout.js mark-rollback >/dev/null || ROLLBACK_OK=0
            ;;
          ROLLING_BACK) ;;
          *) ROLLBACK_OK=0 ;;
        esac
        if [ "$ROLLBACK_OK" = "1" ]; then
          if restore_database_rollback "$DB" "$STAGE_DB" "$BACKUP_DB"; then
            if compose run --rm --no-deps -T backup-tools node scripts/self-hosted-storage-layout.js rollback >/dev/null; then
              log "RESTORE_ROLLBACK=PASS; previous database and previous attachment generation are active"
              RESTORE_ACTIVE=0
            else ROLLBACK_OK=0; fi
          else ROLLBACK_OK=0; fi
        fi
      fi

      if [ "$ROLLBACK_OK" != "1" ]; then
        printf '[install:FAIL] RESTORE_ROLLBACK_FAILED; application and webhook worker remain stopped; the recovery journal is retained\n' >&2
        RC=1
      elif [ "$RESTORE_ACTIVE" = "0" ]; then
        if ! restore_prior_services "$APP_STATE" "$WORKER_STATE"; then
          compose stop app >/dev/null 2>&1 || true
          compose stop webhook-worker >/dev/null 2>&1 || true
          printf '[install:FAIL] previous resource pair is restored but service health/start validation failed\n' >&2
          RC=1
        fi
      fi
    fi
    exit "$RC"
  }
  trap cleanup_restore EXIT

  RESTORE_ACTIVE=1
  stop_writers "$APP_STATE" "$WORKER_STATE"
  mkdir -p backups
  chmod 700 backups
  PRE_RESTORE_FILE="backups/opscore-$STAMP-pre-restore-${BASHPID}.bundle.aesgcm"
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

  # Paired-attachment contract (#564): the staged attachment generation must be
  # verified before the database is renamed. ATTACHMENT_ARCHIVE_MISSING and
  # ATTACHMENT_VOLUME_UNVERIFIED come from the verifier; this hook fails closed
  # with ATTACHMENT_RESTORE_FAILED so a database-only restore can never proceed.
  if ! compose run --rm --no-deps -T backup-tools \
       node scripts/self-hosted-backup-bundle.js attachments-verify >/dev/null; then
    fail "ATTACHMENT_RESTORE_FAILED: staged attachment generation was not verified before the database switch"
  fi
  log "ATTACHMENT_GENERATION_VERIFIED"

  compose exec -T db psql -U postgres -d postgres -v ON_ERROR_STOP=1 \
    -c "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname='$DB' AND pid<>pg_backend_pid();" >/dev/null
  compose exec -T db psql -U postgres -d postgres -v ON_ERROR_STOP=1 \
    -c "ALTER DATABASE \"$DB\" RENAME TO \"$BACKUP_DB\";" >/dev/null
  compose exec -T db psql -U postgres -d postgres -v ON_ERROR_STOP=1 \
    -c "ALTER DATABASE \"$STAGE_DB\" RENAME TO \"$DB\";" >/dev/null

  compose run --rm --no-deps -T backup-tools node scripts/self-hosted-storage-layout.js switch >/dev/null
  compose start app
  health_gate
  compose run --rm --no-deps -T backup-tools node scripts/self-hosted-storage-layout.js assert-ready >/dev/null
  compose run --rm --no-deps -T backup-tools node scripts/self-hosted-storage-layout.js finalize >/dev/null

  RESTORE_ACTIVE=0
  if [ "$WORKER_STATE" = "1" ]; then compose start webhook-worker; fi
  if [ "$WORKER_STATE" = "0" ]; then compose stop webhook-worker >/dev/null 2>&1 || true; fi
  if [ "$APP_STATE" = "0" ]; then compose stop app >/dev/null; fi
  log "RESTORE_OK $FILE; database and attachment generation were authenticated, staged, switched and health-checked"
  RESTORE_END_EPOCH_MS="$(date -u +%s%3N)"
  if [[ "$RESTORE_END_EPOCH_MS" =~ ^[0-9]+$ && "$RESTORE_START_EPOCH_MS" =~ ^[0-9]+$ ]] &&
     [ "$RESTORE_END_EPOCH_MS" -ge "$RESTORE_START_EPOCH_MS" ]; then
    log "RESTORE_RTO_MILLISECONDS $(( RESTORE_END_EPOCH_MS - RESTORE_START_EPOCH_MS ))"
  else
    log "RESTORE_RTO_UNAVAILABLE wall_clock_anomaly=true; restore completed successfully"
  fi
  log "previous database retained as $BACKUP_DB; previous attachment generation retained under .opscore/generations"
)
