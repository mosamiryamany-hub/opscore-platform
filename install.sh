#!/usr/bin/env bash
# OpsCore one-command self-hosted installer (Level B wrapper).
# Wraps the existing Compose stack; adds no new runtime behavior.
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

backup() {
  require_docker
  validate_env
  mkdir -p backups
  local STAMP FILE DB
  STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
  FILE="backups/opscore-${STAMP}.dump"
  DB="$(configured_db)"
  compose exec -T db pg_dump -U postgres -Fc -d "$DB" > "$FILE"
  chmod 600 "$FILE"
  # Validate the custom-format archive using pg_restore bundled in the DB image.
  compose exec -T db pg_restore --list - < "$FILE" >/dev/null 2>&1 || { rm -f "$FILE"; fail "backup verification failed (archive is unreadable)"; }
  log "BACKUP_OK ${FILE} ($(wc -c < "$FILE") bytes)"
}

restore() {
  require_docker
  validate_env
  local FILE="${1:-}" CONFIRM="${2:-}" DB
  [ "$CONFIRM" = "--yes" ] || fail "restore replaces database contents. Re-run: ./install.sh --restore FILE --yes"
  [ -f "$FILE" ] || fail "restore file not found: $FILE"
  DB="$(configured_db)"
  compose exec -T db pg_restore --list - < "$FILE" >/dev/null 2>&1 || fail "not a valid custom-format pg_dump archive"
  log "creating verified pre-restore backup"
  backup
  compose exec -T db psql -U postgres -d "$DB" -c "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname='$DB' AND pid<>pg_backend_pid();" >/dev/null
  compose exec -T db psql -U postgres -d "$DB" -v ON_ERROR_STOP=1 -c "DO \$\$ DECLARE r RECORD; BEGIN FOR r IN SELECT nspname FROM pg_namespace WHERE nspname NOT IN ('pg_catalog','information_schema') AND nspname NOT LIKE 'pg_toast%' AND nspname NOT LIKE 'pg_temp%' LOOP EXECUTE format('DROP SCHEMA %I CASCADE', r.nspname); END LOOP; END \$\$; CREATE SCHEMA public; ALTER SCHEMA public OWNER TO neondb_owner;" >/dev/null
  compose exec -T db psql -U postgres -c "ALTER DATABASE \"$DB\" OWNER TO neondb_owner;" >/dev/null
  compose exec -T db pg_restore -U postgres -d "$DB" --no-owner - < "$FILE" || fail "pg_restore failed; pre-restore backup was retained"
    || fail "pg_restore failed; pre-restore backup was retained"
  log "RESTORE_OK ${FILE}"
}

health_gate() {
  local HOST="${OPSCORE_PUBLIC_HOST:-$(env_value OPSCORE_PUBLIC_HOST)}" PORT="${CADDY_HTTPS_PORT:-$(env_value CADDY_HTTPS_PORT)}"
  HOST="${HOST:-localhost}"
  PORT="${PORT:-443}"
  local URL="https://${HOST}:${PORT}/api/health"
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
    mkdir -p .secrets
    if [ ! -f .secrets/postgres-server.crt ] || [ ! -f .secrets/postgres-server.key ] || [ ! -f .secrets/postgres-ca.crt ]; then
      sh ./scripts/generate-self-hosted-db-certs.sh .secrets
    fi
    compose config --quiet || fail "compose config invalid"
    log "B1 secrets+config OK in $(( $(date +%s) - B1_START ))s"
    B2_START=$(date +%s)
    compose up --build -d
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
