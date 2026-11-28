#!/usr/bin/env bash
# OpsCore one-command self-hosted installer (Level B wrapper).
# Wraps the existing Compose stack; adds no new runtime behavior.
# Usage:
#   ./install.sh              install + start + health gate (prints timings)
#   ./install.sh --wipe       stop and DELETE all data volumes (destructive)
#   ./install.sh --backup     consistent pg_dump backup to backups/
#   ./install.sh --restore FILE  restore a custom-format dump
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

write_env() {
  [ -f .env.self-hosted ] && { log ".env.self-hosted already exists — keeping existing secrets"; return 0; }
  cp ../docs/self-hosted/env.self-hosted.example .env.self-hosted
  local SUPER RUNTIME MIGRATOR WORKER
  SUPER="$(gen_secret)"; RUNTIME="$(gen_secret)"; MIGRATOR="$(gen_secret)"; WORKER="$(gen_secret)"
  sed -i \
    -e "s/^POSTGRES_SUPERUSER_PASSWORD=.*/POSTGRES_SUPERUSER_PASSWORD=${SUPER}/" \
    -e "s/^OPSCORE_RUNTIME_PASSWORD=.*/OPSCORE_RUNTIME_PASSWORD=${RUNTIME}/" \
    -e "s/^OPSCORE_MIGRATOR_PASSWORD=.*/OPSCORE_MIGRATOR_PASSWORD=${MIGRATOR}/" \
    -e "s/^OPSCORE_WORKER_PASSWORD=.*/OPSCORE_WORKER_PASSWORD=${WORKER}/" \
    .env.self-hosted
  chmod 600 .env.self-hosted
  log "generated .env.self-hosted with fresh secrets (0600). Back this file up offline."
}

wipe() {
  require_docker
  [ "${1:-}" = "--yes" ] || fail "wipe deletes ALL data. Re-run with: ./install.sh --wipe --yes"
  compose down -v --remove-orphans || true
  log "wipe complete: containers stopped, volumes deleted"
}

backup() {
  require_docker
  mkdir -p backups
  local STAMP FILE
  STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
  FILE="backups/opscore-${STAMP}.dump"
  compose exec -T db pg_dump -U postgres -Fc -d "${POSTGRES_DB:-opscore}" > "$FILE"
  chmod 600 "$FILE"
  # verify the archive is a readable custom-format dump before claiming success
  pg_restore --list "$FILE" >/dev/null 2>&1 || { rm -f "$FILE"; fail "backup verification failed (pg_restore could not list the archive)"; }
  log "BACKUP_OK ${FILE} ($(wc -c < "$FILE") bytes)"
}

restore() {
  require_docker
  local FILE="${1:-}"
  [ -f "$FILE" ] || fail "restore file not found: $FILE"
  pg_restore --list "$FILE" >/dev/null 2>&1 || fail "not a valid custom-format pg_dump archive"
  compose exec -T db psql -U postgres -d "${POSTGRES_DB:-opscore}" -c "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname='${POSTGRES_DB:-opscore}' AND pid<>pg_backend_pid();" >/dev/null
  compose exec -T db psql -U postgres -d "${POSTGRES_DB:-opscore}" -c "DROP SCHEMA public CASCADE; CREATE SCHEMA public;" >/dev/null
  compose exec -T db psql -U postgres -c "ALTER DATABASE \"${POSTGRES_DB:-opscore}\" OWNER TO neondb_owner;" >/dev/null 2>&1 || true
  pg_restore -h 127.0.0.1 -p "${POSTGRES_PORT:-5432}" -U postgres -d "${POSTGRES_DB:-opscore}" "$FILE" \
    || fail "pg_restore failed"
  log "RESTORE_OK ${FILE}"
}

health_gate() {
  local HOST="${OPSCORE_PUBLIC_HOST:-localhost}" PORT="${CADDY_HTTPS_PORT:-443}"
  local URL="https://${HOST}:${PORT}/api/health"
  log "health gate: polling ${URL}"
  for i in $(seq 1 60); do
    if curl -kfsS "$URL" 2>/dev/null | grep -q '"status":"healthy"'; then
      log "HEALTH_GATE_PASS after attempt ${i}"
      curl -kfsS "$URL"; echo
      return 0
    fi
    sleep 2
  done
  fail "health gate did not pass within 120s — inspect: docker compose -f docker-compose.self-hosted.yml logs app"
}

case "${1:-install}" in
  --wipe) shift; wipe "${1:-}" ;;
  --backup) backup ;;
  --restore) restore "${2:-}" ;;
  install|"")
    require_docker
    B1_START=$(date +%s)
    write_env
    mkdir -p .secrets
    [ -f .secrets/postgres-server.crt ] || sh ./scripts/generate-self-hosted-db-certs.sh .secrets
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
    log "backup/restore/wipe: ./install.sh --backup | --restore FILE | --wipe --yes"
    ;;
  *) fail "unknown option: $1" ;;
esac
