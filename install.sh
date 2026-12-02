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
readonly FILES_HELPER_IMAGE='busybox:1.38.0-musl@sha256:ea2b9914a16a4ac1981994af97b318f7c7d4db76b580c56177f08bf76f4a0be8'

log() { printf '[install:%ss] %s\n' "$(( $(date +%s) - START_TS ))" "$*"; }
fail() { printf '[install:FAIL] %s\n' "$*" >&2; exit 1; }

compose() {
  docker compose --env-file .env.self-hosted -f docker-compose.self-hosted.yml "$@"
}

require_docker() {
  command -v docker >/dev/null 2>&1 || fail "Docker Engine 24+ required (https://docs.docker.com/engine/install/)"
  docker compose version >/dev/null 2>&1 || fail "Docker Compose v2 required"
  node scripts/check-docker-runtime-versions.js || fail "Docker Engine >=24.0.0 and Docker Compose >=2.0.0 are required"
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
  local TARGET ALLOW EXPECTED_HOST CONFIRM_HOST DB CONFIRM_DB EXPECTED_ROLE
  TARGET="$(env_value OPSC_MIGRATION_TARGET_CLASS)"
  [ "${TARGET:-self-hosted}" = "self-hosted" ] || return 0
  EXPECTED_ROLE="$(env_value OPSC_MIGRATION_EXPECTED_OWNER_ROLE)"
  [ "${EXPECTED_ROLE:-postgres}" = "postgres" ] || fail "self-hosted migration now requires OPSC_MIGRATION_EXPECTED_OWNER_ROLE=postgres; update the existing .env.self-hosted after reviewing the one-shot bootstrap boundary"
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

app_files_volume() {
  local APP_CONTAINER VOLUME
  APP_CONTAINER="$(compose ps -q app)"
  [ -n "$APP_CONTAINER" ] || return 1
  VOLUME="$(docker inspect --format '{{range .Mounts}}{{if eq .Destination "/var/lib/opscore/files"}}{{if eq .Type "volume"}}{{.Name}}{{end}}{{end}}{{end}}' "$APP_CONTAINER" 2>/dev/null)"
  [ -n "$VOLUME" ] || return 1
  docker volume inspect "$VOLUME" >/dev/null 2>&1 || return 1
  printf '%s' "$VOLUME"
}

ensure_files_helper() {
  docker image inspect "$FILES_HELPER_IMAGE" >/dev/null 2>&1 || docker pull "$FILES_HELPER_IMAGE" >/dev/null
}

files_helper_run() {
  local VOLUME="$1" MODE="$2" SCRIPT="$3"
  local MOUNT="type=volume,src=${VOLUME},dst=/data/files"
  local INPUT=()
  if [ "$MODE" = "stdin" ]; then
    INPUT=(-i)
  else
    MOUNT="${MOUNT},readonly"
  fi
  docker run --rm "${INPUT[@]}" \
    --network none --read-only --cap-drop ALL \
    --security-opt no-new-privileges=true --user 65532:65532 \
    --mount "$MOUNT" --entrypoint /bin/sh "$FILES_HELPER_IMAGE" -ec "$SCRIPT"
}

backup_files() {
  local OUT="$1" VOLUME
  VOLUME="$(app_files_volume)" || {
    rm -f "$OUT"
    fail "app files named volume is not attached at /var/lib/opscore/files; refusing to record an incomplete backup"
  }
  ensure_files_helper || {
    rm -f "$OUT"
    fail "pinned BusyBox attachment helper is unavailable; no backup was retained"
  }
  if ! files_helper_run "$VOLUME" stdout 'test -d /data/files && tar -czf - -C /data files' > "$OUT"; then
    rm -f "$OUT"
    fail "attachment archive failed; no backup was retained"
  fi
  chmod 600 "$OUT"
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

restore() {
  require_docker
  validate_env
  local FILE="${1:-}" CONFIRM="${2:-}" DB STAMP PREFIX STAGE_DB BACKUP_DB EXISTS
  [ "$CONFIRM" = "--yes" ] || fail "restore replaces database contents. Re-run: ./install.sh --restore FILE --yes"
  [ -f "$FILE" ] || fail "restore file not found: $FILE"
  DB="$(configured_db)"
  verify_archive "$FILE" || fail "not a valid custom-format pg_dump archive"
  log "creating verified pre-restore backup"
  backup

  STAMP="$(date -u +%Y%m%dT%H%M%S)"
  PREFIX="${DB:0:20}"
  STAGE_DB="${PREFIX}_restore_${STAMP}_$$"
  BACKUP_DB="${PREFIX}_before_${STAMP}_$$"
  EXISTS="$(compose exec -T db psql -U postgres -d postgres -Atqc "SELECT 1 FROM pg_database WHERE datname IN ('$STAGE_DB','$BACKUP_DB')")"
  [ -z "$EXISTS" ] || fail "temporary restore/rollback database name already exists; retry"

  log "restoring archive into isolated staging database $STAGE_DB"
  compose exec -T db createdb -U postgres --template=template0 --owner=neondb_owner "$STAGE_DB"
  RESTORE_CONTAINER_FILE="/tmp/opscore-restore-$(date +%s%N)-$(basename "$FILE")"
  if ! compose cp "$FILE" "db:$RESTORE_CONTAINER_FILE" >/dev/null; then
    compose exec -T db dropdb -U postgres "$STAGE_DB" >/dev/null 2>&1 || true
    fail "could not copy restore archive into DB container; original database was not changed"
  fi
  if ! compose exec -T db pg_restore -U postgres -d "$STAGE_DB" "$RESTORE_CONTAINER_FILE"; then
    compose exec -T db rm -f "$RESTORE_CONTAINER_FILE" >/dev/null 2>&1 || true
    compose exec -T db dropdb -U postgres "$STAGE_DB" >/dev/null 2>&1 || true
    fail "staging restore failed; original database was not changed"
  fi
  compose exec -T db rm -f "$RESTORE_CONTAINER_FILE" >/dev/null
  if ! compose exec -T db psql -U postgres -d "$STAGE_DB" -v ON_ERROR_STOP=1 -c "SELECT 1;" >/dev/null; then
    compose exec -T db dropdb -U postgres "$STAGE_DB" >/dev/null 2>&1 || true
    fail "staging database validation failed; original database was not changed"
  fi

  compose stop app
  compose exec -T db psql -U postgres -d postgres -v ON_ERROR_STOP=1 -c "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname='$DB' AND pid<>pg_backend_pid();" >/dev/null
  compose exec -T db psql -U postgres -d postgres -v ON_ERROR_STOP=1 -c "ALTER DATABASE \"$DB\" RENAME TO \"$BACKUP_DB\";" >/dev/null
  if ! compose exec -T db psql -U postgres -d postgres -v ON_ERROR_STOP=1 -c "ALTER DATABASE \"$STAGE_DB\" RENAME TO \"$DB\";" >/dev/null; then
    if compose exec -T db psql -U postgres -d postgres -v ON_ERROR_STOP=1 -c "ALTER DATABASE \"$BACKUP_DB\" RENAME TO \"$DB\";" >/dev/null; then
      compose start app >/dev/null 2>&1 || true
      fail "database swap failed; original database restored; staging database $STAGE_DB retained"
    fi
    fail "database swap and automatic rollback failed; previous database remains $BACKUP_DB and app is stopped"
  fi
  if ! compose exec -T db psql -U postgres -d "$DB" -v ON_ERROR_STOP=1 -c "SELECT 1;" >/dev/null; then
    if compose exec -T db psql -U postgres -d postgres -v ON_ERROR_STOP=1 -c "ALTER DATABASE \"$DB\" RENAME TO \"$STAGE_DB\";" >/dev/null &&
       compose exec -T db psql -U postgres -d postgres -v ON_ERROR_STOP=1 -c "ALTER DATABASE \"$BACKUP_DB\" RENAME TO \"$DB\";" >/dev/null; then
      compose start app >/dev/null 2>&1 || true
      fail "post-swap validation failed; original database restored; failed restore retained as $STAGE_DB"
    fi
    fail "post-swap validation and automatic rollback failed; previous database remains $BACKUP_DB and app is stopped"
  fi
  compose start app
  health_gate
  local FILES
  FILES="$(files_archive_for "$FILE" 2>/dev/null || true)"
  if [ -z "${FILES:-}" ] || [ ! -f "$FILES" ] || [ ! -s "$FILES" ]; then
    fail "ATTACHMENT_ARCHIVE_MISSING: no non-empty attachment archive for ${FILE}; database was restored but RESTORE_OK is withheld (previous database retained as ${BACKUP_DB})"
  fi
  log "restoring attachment files from $FILES"
  local FILES_VOLUME
  FILES_VOLUME="$(app_files_volume)" || fail "ATTACHMENT_VOLUME_UNVERIFIED: app files named volume is not attached; RESTORE_OK is withheld"
  ensure_files_helper || fail "ATTACHMENT_RESTORE_FAILED: pinned BusyBox attachment helper is unavailable; RESTORE_OK is withheld"
  if ! files_helper_run "$FILES_VOLUME" stdin 'tar -xzf - -C /data' < "$FILES"; then
    fail "ATTACHMENT_RESTORE_FAILED: archive ${FILES} could not be extracted; database was restored but RESTORE_OK is withheld (previous database retained as ${BACKUP_DB})"
  fi
  if ! files_helper_run "$FILES_VOLUME" stdout 'test -d /data/files' >/dev/null 2>&1; then
    fail "ATTACHMENT_VOLUME_UNVERIFIED: /var/lib/opscore/files named volume is not readable after extraction; RESTORE_OK is withheld"
  fi
  log "RESTORE_OK ${FILE}; database and attachments both verified; previous database retained as ${BACKUP_DB}"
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
