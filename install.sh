#!/usr/bin/env bash
# OpsCore one-command self-hosted installer (Level B wrapper).
# Wraps the existing Compose stack with fail-closed setup and recovery guardrails.
# Usage:
#   ./install.sh              install + start + health gate (prints timings)
#   ./install.sh --wipe       stop and DELETE all data volumes (destructive)
#   ./install.sh --backup     consistent pg_dump backup to backups/
#   ./install.sh --restore FILE --yes  backup current DB, then restore (destructive)
set -euo pipefail

cd "$(dirname "$0")/backend"
START_TS=$(date +%s)

log() { printf '[install:%ss] %s\n' "$(( $(date +%s) - START_TS ))" "$*"; }
fail() { printf '[install:FAIL] %s\n' "$*" >&2; exit 1; }

compose() {
  docker compose --env-file .env.self-hosted -f docker-compose.self-hosted.yml "$@"
}

require_docker() {
  command -v docker >/dev/null 2>&1 || fail "Docker Engine 24+ required (https://docs.docker.com/engine/install/)"
  docker compose version >/dev/null 2>&1 || fail "Docker Compose v2 required"
}

gen_secret() { openssl rand -hex 24; }

env_value() {
  local KEY="$1"
  sed -n "s/^${KEY}=//p" .env.self-hosted | tail -n 1
}

validate_env() {
  [ -f .env.self-hosted ] || fail ".env.self-hosted is missing; run ./install.sh first"
  chmod 600 .env.self-hosted
  local KEY VALUE
  for KEY in POSTGRES_SUPERUSER_PASSWORD OPSCORE_RUNTIME_PASSWORD OPSCORE_MIGRATOR_PASSWORD OPSCORE_WORKER_PASSWORD; do
    VALUE="$(env_value "$KEY")"
    [ -n "$VALUE" ] || fail "$KEY is empty or missing in .env.self-hosted"
    case "$VALUE" in
      change-me*|CHANGE_ME*|password|Password|password123) fail "$KEY contains a placeholder or weak default" ;;
      *) ;;
    esac
    [ "${#VALUE}" -ge 32 ] || fail "$KEY must contain at least 32 characters"
  done
  # A1 guard: the secrets file is Compose interpolation input ONLY. If any service
  # regains `env_file:`, every role password reaches every service again.
  if grep -qE "^[[:space:]]*env_file:" docker-compose.self-hosted.yml; then
    fail "docker-compose.self-hosted.yml still uses env_file; every role secret would reach every service"
  fi
  node scripts/assert-compose-secret-boundary.js docker-compose.self-hosted.yml .env.self-hosted \
    || fail "compose secret boundary check failed (resolved model exposes a foreign role secret)"
  local DB
  DB="$(env_value POSTGRES_DB)"
  DB="${DB:-opscore}"
  [[ "$DB" =~ ^[A-Za-z_][A-Za-z0-9_]*$ ]] || fail "POSTGRES_DB must be a simple SQL identifier"
}

configured_db() {
  local DB
  DB="$(env_value POSTGRES_DB)"
  printf '%s' "${DB:-opscore}"
}

validate_migration_gate() {
  local TARGET ALLOW EXPECTED_HOST CONFIRM_HOST DB CONFIRM_DB
  TARGET="$(env_value OPSC_MIGRATION_TARGET_CLASS)"
  [ "${TARGET:-self-hosted}" = "self-hosted" ] || return 0
  ALLOW="$(env_value OPSC_MIGRATION_ALLOW_SELF_HOSTED)"
  EXPECTED_HOST="$(env_value OPSC_MIGRATION_EXPECTED_HOST)"
  CONFIRM_HOST="$(env_value OPSC_MIGRATION_CONFIRM_HOST)"
  DB="$(configured_db)"
  CONFIRM_DB="$(env_value OPSC_MIGRATION_CONFIRM_DATABASE)"
  [ "$ALLOW" = "1" ] || fail "self-hosted migrations are fail-closed; set OPSC_MIGRATION_ALLOW_SELF_HOSTED=1 in backend/.env.self-hosted after reviewing this local target"
  [ -n "$EXPECTED_HOST" ] && [ "$CONFIRM_HOST" = "$EXPECTED_HOST" ] || fail "confirm the migration host by setting OPSC_MIGRATION_CONFIRM_HOST=$EXPECTED_HOST (expected host: $EXPECTED_HOST)"
  [ "$CONFIRM_DB" = "$DB" ] || fail "confirm the migration database by setting OPSC_MIGRATION_CONFIRM_DATABASE=$DB"
}

write_env() {
  umask 077
  if [ ! -f .env.self-hosted ]; then
    cp ../docs/self-hosted/env.self-hosted.example .env.self-hosted
    local SUPER RUNTIME MIGRATOR WORKER
    SUPER="$(gen_secret)"; RUNTIME="$(gen_secret)"; MIGRATOR="$(gen_secret)"; WORKER="$(gen_secret)"
    sed -i \
      -e "s/^POSTGRES_SUPERUSER_PASSWORD=.*/POSTGRES_SUPERUSER_PASSWORD=${SUPER}/" \
      -e "s/^OPSCORE_RUNTIME_PASSWORD=.*/OPSCORE_RUNTIME_PASSWORD=${RUNTIME}/" \
      -e "s/^OPSCORE_MIGRATOR_PASSWORD=.*/OPSCORE_MIGRATOR_PASSWORD=${MIGRATOR}/" \
      -e "s/^OPSCORE_WORKER_PASSWORD=.*/OPSCORE_WORKER_PASSWORD=${WORKER}/" \
      .env.self-hosted
    log "generated .env.self-hosted with fresh secrets (0600). Back this file up offline."
    cat > .env.app <<'APPENV'
# Application-visible settings only. Role passwords stay in .env.self-hosted and
# reach services solely through Compose interpolation of their own variables.
OPSCORE_PUBLIC_HOST=localhost
OPSC_EXPECTED_INSTANCES=1
OPSC_PRODUCTION_HOLD=true
APPENV
    chmod 600 .env.app
    log "generated .env.app with non-secret application settings (0600)."
  else
    log ".env.self-hosted exists; preserving configured secrets"
  fi
  validate_env
}

wipe() {
  require_docker
  validate_env
  [ "${1:-}" = "--yes" ] || fail "wipe deletes ALL data. Re-run with: ./install.sh --wipe --yes"
  compose down -v --remove-orphans
  log "wipe complete: containers stopped, volumes deleted"
}

verify_archive() {
  local FILE="$1" CONTAINER_FILE
  CONTAINER_FILE="/tmp/opscore-archive-verify-$(date +%s%N)-$(basename "$FILE")"
  # Compose exec stdin piping is not reliable across all Docker Compose versions.
  # Copy the exact artifact into the DB container, then validate it by filename.
  compose cp "$FILE" "db:$CONTAINER_FILE" >/dev/null
  if ! compose exec -T db pg_restore --list "$CONTAINER_FILE" >/dev/null; then
    compose exec -T db rm -f "$CONTAINER_FILE" >/dev/null 2>&1 || true
    return 1
  fi
  compose exec -T db rm -f "$CONTAINER_FILE" >/dev/null
}

# Attachments written by the local file provider live in the app files volume.
# PostgreSQL-provider attachments are already inside pg_dump, but the volume is
# archived too so a backup is a complete recovery point for both providers.
files_archive_for() {
  printf '%s/opscore-files-%s.tar.gz' "$(dirname "$1")" "$(basename "$1" | sed -n 's/^opscore-\(.*\)\.dump$/\1/p')"
}

backup_files() {
  local OUT="$1"
  if ! compose exec -T app sh -c 'test -d /var/lib/opscore/files' >/dev/null 2>&1; then
    rm -f "$OUT"
    fail "app files volume is not mounted at /var/lib/opscore/files; refusing to record an incomplete backup"
  fi
  if ! compose exec -T app sh -c "tar --exclude='files/.opscore-restore-stage-*' --exclude='files/.opscore-restore-previous-*' -czf - -C /var/lib/opscore files 2>/dev/null" > "$OUT"; then
    rm -f "$OUT"
    fail "attachment archive failed; no backup was retained"
  fi
  chmod 600 "$OUT"
}


verify_files_archive() {
  local FILE="$1"
  [ -f "$FILE" ] && [ -s "$FILE" ] || return 1
  tar -tzf "$FILE" >/dev/null 2>&1 || return 1
  # Only regular files/directories are allowed; reject links and special files.
  LC_ALL=C tar --quoting-style=escape -tvzf "$FILE" 2>/dev/null | awk '
    { kind = substr($0, 1, 1); if (kind != "-" && kind != "d") unsafe = 1 }
    END { if (NR == 0 || unsafe) exit 1 }
  ' || return 1
  LC_ALL=C tar --quoting-style=escape -tzf "$FILE" | awk '
    {
      seen = 1; entry = $0; sub(/^\.\//, "", entry)
      if (entry !~ /^files(\/|$)/ || entry ~ /^\// || entry ~ /(^|\/)\.\.(\/|$)/ || entry ~ /\\/ || entry ~ /\\x[0-9A-Fa-f][0-9A-Fa-f]/) unsafe = 1
    }
    END { exit (seen && !unsafe) ? 0 : 1 }
  '
}
backup() {
  require_docker
  validate_env
  mkdir -p backups
  local STAMP FILE FILES DB
  STAMP="$(date -u +%Y%m%dT%H%M%S%N)"
  FILE="backups/opscore-${STAMP}.dump"
  DB="$(configured_db)"
  if ! compose exec -T db pg_dump -U postgres -Fc -d "$DB" > "$FILE"; then
    rm -f "$FILE"
    fail "pg_dump failed; no backup was retained"
  fi
  chmod 600 "$FILE"
  if ! verify_archive "$FILE"; then
    rm -f "$FILE"
    fail "backup verification failed (pg_restore rejected the copied archive)"
  fi
  FILES="$(files_archive_for "$FILE")"
  backup_files "$FILES"
  log "BACKUP_OK ${FILE} ($(wc -c < "$FILE") bytes)"
  log "BACKUP_FILES_OK ${FILES} ($(wc -c < "$FILES") bytes)"
}

app_volume_shell() {
  compose run --rm -T --no-deps --entrypoint sh app -c "$1"
}

rollback_restore() {
  local DB="$1" STAGE_DB="$2" BACKUP_DB="$3" STAGE_ROOT="$4" PREVIOUS_ROOT="$5" DB_SWAPPED="$6" FILES_SWAPPED="$7"
  local rollback_failed=0
  compose stop app >/dev/null 2>&1 || true
  # The named volume is mounted at /var/lib/opscore/files and cannot itself
  # be renamed. Restore its contents in place. The marker distinguishes a
  # partially installed new tree from a partial move of the old tree.
  if app_volume_shell "set -eu; PREVIOUS_ROOT='$PREVIOUS_ROOT'; STAGE_ROOT='$STAGE_ROOT'; if [ -d \"\$PREVIOUS_ROOT\" ]; then if [ -f \"\$PREVIOUS_ROOT/.opscore-stage-install-started\" ]; then for path in /var/lib/opscore/files/* /var/lib/opscore/files/.[!.]* /var/lib/opscore/files/..?*; do [ -e \"\$path\" ] || [ -L \"\$path\" ] || continue; case \"\$path\" in \"\$STAGE_ROOT\"|\"\$PREVIOUS_ROOT\") continue ;; esac; rm -rf \"\$path\"; done; fi; rm -f \"\$PREVIOUS_ROOT/.opscore-stage-install-started\"; for path in \"\$PREVIOUS_ROOT\"/* \"\$PREVIOUS_ROOT\"/.[!.]* \"\$PREVIOUS_ROOT\"/..?*; do [ -e \"\$path\" ] || [ -L \"\$path\" ] || continue; mv \"\$path\" /var/lib/opscore/files/; done; fi; rm -rf \"\$STAGE_ROOT\""; then
    :
  else
    rollback_failed=1
  fi
  if [ "$DB_SWAPPED" = "1" ]; then
    if compose exec -T db psql -U postgres -d postgres -v ON_ERROR_STOP=1 -c "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname='$DB' AND pid<>pg_backend_pid();" >/dev/null &&
       compose exec -T db psql -U postgres -d postgres -v ON_ERROR_STOP=1 -c "ALTER DATABASE \"$DB\" RENAME TO \"$STAGE_DB\";" >/dev/null; then
      compose exec -T db psql -U postgres -d postgres -v ON_ERROR_STOP=1 -c "ALTER DATABASE \"$BACKUP_DB\" RENAME TO \"$DB\";" >/dev/null || rollback_failed=1
    else
      rollback_failed=1
    fi
  fi
  app_volume_shell "rm -rf '$STAGE_ROOT'" >/dev/null 2>&1 || true
  if [ "$rollback_failed" -eq 0 ]; then compose start app >/dev/null 2>&1 || rollback_failed=1; fi
  [ "$rollback_failed" -eq 0 ]
}

restore() {
  require_docker
  validate_env
  local FILE="$1" CONFIRM="$2" DB STAMP PREFIX STAGE_DB BACKUP_DB EXISTS FILES
  local STAGE_ROOT PREVIOUS_ROOT DB_SWAPPED=0 FILES_SWAPPED=0
  [ "$CONFIRM" = "--yes" ] || fail "restore replaces database contents. Re-run: ./install.sh --restore FILE --yes"
  [ -f "$FILE" ] || fail "restore file not found: $FILE"
  DB="$(configured_db)"
  verify_archive "$FILE" || fail "not a valid custom-format pg_dump archive"
  FILES="$(files_archive_for "$FILE" 2>/dev/null || true)"
  verify_files_archive "$FILES" || fail "ATTACHMENT_ARCHIVE_INVALID: missing, empty, corrupt, unsafe, linked, or special attachment archive; original database was not changed"
  log "creating verified pre-restore backup"
  backup

  STAMP="$(date -u +%Y%m%dT%H%M%S%N)"
  PREFIX="$(printf '%s' "$DB" | cut -c1-20)"
  STAGE_DB="$PREFIX"_restore_"$STAMP"_$$
  BACKUP_DB="$PREFIX"_before_"$STAMP"_$$
  STAGE_ROOT="/var/lib/opscore/files/.opscore-restore-stage-$STAMP-$$"
  PREVIOUS_ROOT="/var/lib/opscore/files/.opscore-restore-previous-$STAMP-$$"
  EXISTS="$(compose exec -T db psql -U postgres -d postgres -Atqc "SELECT 1 FROM pg_database WHERE datname IN ('$STAGE_DB','$BACKUP_DB')")"
  [ -z "$EXISTS" ] || fail "temporary restore/rollback database name already exists; retry"

  log "extracting attachments into isolated staging directory on persistent volume"
  if ! app_volume_shell "set -eu; test -d /var/lib/opscore/files; test ! -e '$STAGE_ROOT'; mkdir -p '$STAGE_ROOT'" ||
     ! app_volume_shell "set -eu; tar -xzf - --no-same-owner --no-same-permissions -C '$STAGE_ROOT'; test -d '$STAGE_ROOT/files'; test ! -L '$STAGE_ROOT/files'" < "$FILES"; then
    app_volume_shell "rm -rf '$STAGE_ROOT'" >/dev/null 2>&1 || true
    fail "ATTACHMENT_STAGE_FAILED: extraction failed; live attachments and database were not changed"
  fi

  log "restoring database archive into isolated staging database $STAGE_DB"
  if ! compose exec -T db createdb -U postgres --template=template0 --owner=neondb_owner "$STAGE_DB"; then
    app_volume_shell "rm -rf '$STAGE_ROOT'" >/dev/null 2>&1 || true
    fail "could not create staging database; live data was not changed"
  fi
  local RESTORE_CONTAINER_FILE="/tmp/opscore-restore-$(date +%s%N)-$(basename "$FILE")"
  if ! compose cp "$FILE" "db:$RESTORE_CONTAINER_FILE" >/dev/null ||
     ! compose exec -T db pg_restore -U postgres -d "$STAGE_DB" "$RESTORE_CONTAINER_FILE" ||
     ! compose exec -T db psql -U postgres -d "$STAGE_DB" -v ON_ERROR_STOP=1 -c "SELECT 1;" >/dev/null; then
    compose exec -T db rm -f "$RESTORE_CONTAINER_FILE" >/dev/null 2>&1 || true
    compose exec -T db dropdb -U postgres "$STAGE_DB" >/dev/null 2>&1 || true
    app_volume_shell "rm -rf '$STAGE_ROOT'" >/dev/null 2>&1 || true
    fail "staging database restore or validation failed; live data was not changed"
  fi
  compose exec -T db rm -f "$RESTORE_CONTAINER_FILE" >/dev/null

  log "entering maintenance window and swapping database and attachments"
  compose stop app || {
    compose exec -T db dropdb -U postgres "$STAGE_DB" >/dev/null 2>&1 || true
    app_volume_shell "rm -rf '$STAGE_ROOT'" >/dev/null 2>&1 || true
    fail "could not stop app; live data was not changed"
  }
  if ! compose exec -T db psql -U postgres -d postgres -v ON_ERROR_STOP=1 -c "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname='$DB' AND pid<>pg_backend_pid();" >/dev/null ||
     ! compose exec -T db psql -U postgres -d postgres -v ON_ERROR_STOP=1 -c "ALTER DATABASE \"$DB\" RENAME TO \"$BACKUP_DB\";" >/dev/null; then
    compose start app >/dev/null 2>&1 || true
    compose exec -T db dropdb -U postgres "$STAGE_DB" >/dev/null 2>&1 || true
    app_volume_shell "rm -rf '$STAGE_ROOT'" >/dev/null 2>&1 || true
    fail "database backup rename failed; original data remains in place"
  fi
  if ! compose exec -T db psql -U postgres -d postgres -v ON_ERROR_STOP=1 -c "ALTER DATABASE \"$STAGE_DB\" RENAME TO \"$DB\";" >/dev/null; then
    if compose exec -T db psql -U postgres -d postgres -v ON_ERROR_STOP=1 -c "ALTER DATABASE \"$BACKUP_DB\" RENAME TO \"$DB\";" >/dev/null; then
      compose start app >/dev/null 2>&1 || true
      app_volume_shell "rm -rf '$STAGE_ROOT'" >/dev/null 2>&1 || true
      fail "database swap failed; original database restored; attachments unchanged"
    fi
    fail "database swap and rollback failed; previous database remains $BACKUP_DB and app is stopped"
  fi
  DB_SWAPPED=1

  if ! app_volume_shell "set -eu; PREVIOUS_ROOT='$PREVIOUS_ROOT'; STAGE_ROOT='$STAGE_ROOT'; mkdir -p \"\$PREVIOUS_ROOT\"; for path in /var/lib/opscore/files/* /var/lib/opscore/files/.[!.]* /var/lib/opscore/files/..?*; do [ -e \"\$path\" ] || [ -L \"\$path\" ] || continue; case \"\$path\" in \"\$STAGE_ROOT\"|\"\$PREVIOUS_ROOT\") continue ;; esac; mv \"\$path\" \"\$PREVIOUS_ROOT/\"; done; : > \"\$PREVIOUS_ROOT/.opscore-stage-install-started\"; for path in \"\$STAGE_ROOT/files\"/* \"\$STAGE_ROOT/files\"/.[!.]* \"\$STAGE_ROOT/files\"/..?*; do [ -e \"\$path\" ] || [ -L \"\$path\" ] || continue; mv \"\$path\" /var/lib/opscore/files/; done; test -d /var/lib/opscore/files"; then
    rollback_restore "$DB" "$STAGE_DB" "$BACKUP_DB" "$STAGE_ROOT" "$PREVIOUS_ROOT" "$DB_SWAPPED" "$FILES_SWAPPED" ||
      fail "attachment swap failed and coordinated rollback was incomplete; app remains stopped"
    fail "attachment swap failed; original database and attachments restored"
  fi
  FILES_SWAPPED=1

  if ! compose exec -T db psql -U postgres -d "$DB" -v ON_ERROR_STOP=1 -c "SELECT 1;" >/dev/null; then
    rollback_restore "$DB" "$STAGE_DB" "$BACKUP_DB" "$STAGE_ROOT" "$PREVIOUS_ROOT" "$DB_SWAPPED" "$FILES_SWAPPED" ||
      fail "post-swap validation failed and coordinated rollback was incomplete; app remains stopped"
    fail "post-swap validation failed; original database and attachments restored"
  fi
  if ! compose start app >/dev/null; then
    rollback_restore "$DB" "$STAGE_DB" "$BACKUP_DB" "$STAGE_ROOT" "$PREVIOUS_ROOT" "$DB_SWAPPED" "$FILES_SWAPPED" ||
      fail "app startup failed and coordinated rollback was incomplete; app remains stopped"
    fail "app startup failed; original database and attachments restored"
  fi
  if ! health_gate --return-status; then
    rollback_restore "$DB" "$STAGE_DB" "$BACKUP_DB" "$STAGE_ROOT" "$PREVIOUS_ROOT" "$DB_SWAPPED" "$FILES_SWAPPED" ||
      fail "health gate failed and coordinated rollback was incomplete; app remains stopped"
    fail "HEALTH_GATE_FAILED: coordinated rollback restored previous database and attachments"
  fi
  app_volume_shell "rm -f \"$PREVIOUS_ROOT/.opscore-stage-install-started\"; rmdir \"$STAGE_ROOT/files\" \"$STAGE_ROOT\" 2>/dev/null || true" >/dev/null 2>&1 || true
  log "RESTORE_OK $FILE; database and attachments passed health gate; previous attachment contents retained under $PREVIOUS_ROOT"
}
health_gate() {
  local HOST="${OPSCORE_PUBLIC_HOST:-$(env_value OPSCORE_PUBLIC_HOST)}" PORT="${CADDY_HTTPS_PORT:-$(env_value CADDY_HTTPS_PORT)}"
  HOST="${HOST:-localhost}"
  PORT="${PORT:-443}"
  local URL_HOST="$HOST"
  [ "$HOST" = "::1" ] && URL_HOST="[::1]"
  local URL="https://${URL_HOST}:${PORT}/api/health"
  local CURL_TLS=()
  # Caddy's local development certificate is intentionally untrusted. Only localhost
  # may bypass CA validation; public buyer hostnames must pass normal TLS verification.
  case "$HOST" in
    localhost|127.0.0.1|\[::1\]|::1) CURL_TLS=(-k) ;;
    *) CURL_TLS=() ;;
  esac
  log "health gate: polling ${URL}"
  for i in $(seq 1 60); do
    if curl "${CURL_TLS[@]}" -fsS --connect-timeout 5 --max-time 15 "$URL" 2>/dev/null | grep -q '"status":"healthy"'; then
      log "HEALTH_GATE_PASS after attempt ${i}"
      curl "${CURL_TLS[@]}" -fsS --connect-timeout 5 --max-time 15 "$URL"; echo
      return 0
    fi
    sleep 2
  done
  if [ "${1:-}" = "--return-status" ]; then return 1; fi
  fail "health gate did not pass within 120s — inspect: docker compose -f docker-compose.self-hosted.yml logs app"
}

case "${1:-install}" in
  --wipe) shift; wipe "${1:-}" ;;
  --backup) backup ;;
  --restore) restore "${2:-}" "${3:-}" ;;
  install|"")
    require_docker
    B1_START=$(date +%s)
    write_env
    validate_migration_gate
    mkdir -p .secrets
    if [ ! -f .secrets/postgres-server.crt ] || [ ! -f .secrets/postgres-server.key ] || [ ! -f .secrets/postgres-ca.crt ]; then
      sh ./scripts/generate-self-hosted-db-certs.sh .secrets
    fi
    compose config --quiet || fail "compose config invalid"
    log "B1 secrets+config OK in $(( $(date +%s) - B1_START ))s"
    B2_START=$(date +%s)
    if ! compose up --build -d; then
      log "Compose startup failed; printing migration and service diagnostics"
      compose logs --no-color --tail=200 migrate db app caddy || true
      fail "B2 stack startup failed; inspect the logs above before retrying"
    fi
    log "B2 stack up in $(( $(date +%s) - B2_START ))s"
    B3_START=$(date +%s)
    health_gate
    log "B3 health gate OK in $(( $(date +%s) - B3_START ))s"
    log "TOTAL $(( $(date +%s) - START_TS ))s"
    log "next: create your organization (real data, no demo rows):"
    log "  docker compose --env-file .env.self-hosted -f docker-compose.self-hosted.yml exec app node scripts/bootstrap.js"
    log "backup/restore/wipe: ./install.sh --backup | --restore FILE --yes | --wipe --yes"
    ;;
  *) fail "unknown option: $1" ;;
esac
