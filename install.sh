#!/usr/bin/env bash
# OpsCore one-command self-hosted installer (Level B wrapper).
# Wraps the existing Compose stack with fail-closed setup and recovery guardrails.
# Usage:
#   ./install.sh              install + start + health gate (prints timings)
#   ./install.sh --wipe       stop and DELETE all data volumes (destructive)
#   ./install.sh --backup     authenticated AES-256-GCM DB+attachments bundle
#   ./install.sh --restore FILE.bundle.aesgcm --yes  verified local paired restore (destructive)
#   ./install.sh --restore s3://bucket/key --yes       verified off-host paired restore (destructive)
#   ./install.sh --recover-restore  reconcile an interrupted paired restore before startup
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

ensure_tenant_context_key() {
  local JSON_CONFIG KEY KID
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
        } catch { process.exit(1); }
      });
    ' || fail "OPSC_TENANT_CONTEXT_KEY_JSON is invalid"
    return 0
  fi
  KEY="$(env_value OPSC_TENANT_CONTEXT_HMAC_KEY)"
  KID="$(env_value OPSC_TENANT_CONTEXT_KEY_ID)"
  if [ -z "$KEY" ] && [ -z "$KID" ]; then
    KEY="$(openssl rand -hex 32)"
    KID="self-hosted-$(openssl rand -hex 8)"
    if grep -q '^OPSC_TENANT_CONTEXT_HMAC_KEY=' .env.self-hosted; then
      sed -i "s|^OPSC_TENANT_CONTEXT_HMAC_KEY=.*|OPSC_TENANT_CONTEXT_HMAC_KEY=$KEY|" .env.self-hosted
    else
      printf '\nOPSC_TENANT_CONTEXT_HMAC_KEY=%s\n' "$KEY" >> .env.self-hosted
    fi
    if grep -q '^OPSC_TENANT_CONTEXT_KEY_ID=' .env.self-hosted; then
      sed -i "s|^OPSC_TENANT_CONTEXT_KEY_ID=.*|OPSC_TENANT_CONTEXT_KEY_ID=$KID|" .env.self-hosted
    else
      printf '\nOPSC_TENANT_CONTEXT_KEY_ID=%s\n' "$KID" >> .env.self-hosted
    fi
    chmod 600 .env.self-hosted
    log "generated stable self-hosted tenant-context signing key; preserve .env.self-hosted offline"
  elif [[ ! "$KEY" =~ ^[a-fA-F0-9]{64}$ ]] || [[ ! "$KID" =~ ^[A-Za-z0-9._-]{1,64}$ ]]; then
    fail "OPSC_TENANT_CONTEXT_HMAC_KEY and OPSC_TENANT_CONTEXT_KEY_ID must both be valid; refusing partial signing configuration"
  fi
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
  local BACKUP_KEY BACKUP_KEY_BYTES
  BACKUP_KEY="$(env_value OPSC_BACKUP_ENCRYPTION_KEY)"
  [[ "$BACKUP_KEY" =~ ^[A-Za-z0-9+/]{43}=$ ]] || fail "OPSC_BACKUP_ENCRYPTION_KEY must be Base64 for exactly 32 random bytes"
  BACKUP_KEY_BYTES="$(printf '%s' "$BACKUP_KEY" | openssl base64 -d -A 2>/dev/null | wc -c | tr -d '[:space:]' || true)"
  [ "$BACKUP_KEY_BYTES" = "32" ] || fail "OPSC_BACKUP_ENCRYPTION_KEY must decode to exactly 32 bytes"
  local TOKEN_FP_KEY
  TOKEN_FP_KEY="$(env_value OPSC_TOKEN_FP_KEY)"
  [[ "$TOKEN_FP_KEY" =~ ^[a-fA-F0-9]{64}$ ]] || fail "OPSC_TOKEN_FP_KEY must be exactly 64 hexadecimal characters (32 random bytes)"

  # PostgreSQL RLS session assertions are HMAC-signed. Refuse to start a
  # self-hosted app with a missing/placeholder tenant-context key or key ID.
  # This key is intentionally distinct from the token-fingerprint key.
  local TENANT_CONTEXT_KEY TENANT_CONTEXT_KEY_ID
  TENANT_CONTEXT_KEY="$(env_value OPSC_TENANT_CONTEXT_HMAC_KEY)"
  [[ "$TENANT_CONTEXT_KEY" =~ ^[a-fA-F0-9]{64}$ ]] || fail "OPSC_TENANT_CONTEXT_HMAC_KEY must be exactly 64 hexadecimal characters (32 random bytes)"
  [ "$TENANT_CONTEXT_KEY" != "$TOKEN_FP_KEY" ] || fail "OPSC_TENANT_CONTEXT_HMAC_KEY must be distinct from OPSC_TOKEN_FP_KEY"
  TENANT_CONTEXT_KEY_ID="$(env_value OPSC_TENANT_CONTEXT_KEY_ID)"
  [ -n "$TENANT_CONTEXT_KEY_ID" ] || fail "OPSC_TENANT_CONTEXT_KEY_ID is required"
  [ "${#TENANT_CONTEXT_KEY_ID}" -le 64 ] || fail "OPSC_TENANT_CONTEXT_KEY_ID must be at most 64 characters"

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
    local SUPER RUNTIME MIGRATOR WORKER BACKUP_KEY TOKEN_FP_KEY TENANT_CONTEXT_KEY
    SUPER="$(gen_secret)"; RUNTIME="$(gen_secret)"; MIGRATOR="$(gen_secret)"; WORKER="$(gen_secret)"
    BACKUP_KEY="$(openssl rand -base64 32 | tr -d '\n')"
    TOKEN_FP_KEY="$(openssl rand -hex 32)"
    TENANT_CONTEXT_KEY="$(openssl rand -hex 32)"
    sed -i \
      -e "s/^POSTGRES_SUPERUSER_PASSWORD=.*/POSTGRES_SUPERUSER_PASSWORD=${SUPER}/" \
      -e "s/^OPSCORE_RUNTIME_PASSWORD=.*/OPSCORE_RUNTIME_PASSWORD=${RUNTIME}/" \
      -e "s/^OPSCORE_MIGRATOR_PASSWORD=.*/OPSCORE_MIGRATOR_PASSWORD=${MIGRATOR}/" \
      -e "s/^OPSCORE_WORKER_PASSWORD=.*/OPSCORE_WORKER_PASSWORD=${WORKER}/" \
      -e "s|^OPSC_BACKUP_ENCRYPTION_KEY=.*|OPSC_BACKUP_ENCRYPTION_KEY=${BACKUP_KEY}|" \
      -e "s|^OPSC_TOKEN_FP_KEY=.*|OPSC_TOKEN_FP_KEY=${TOKEN_FP_KEY}|" \
      -e "s|^OPSC_TENANT_CONTEXT_HMAC_KEY=.*|OPSC_TENANT_CONTEXT_HMAC_KEY=${TENANT_CONTEXT_KEY}|" \
      -e "s|^OPSC_TENANT_CONTEXT_KEY_ID=.*|OPSC_TENANT_CONTEXT_KEY_ID=self-hosted-1|" \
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
    local EXISTING_BACKUP_KEY EXISTING_TOKEN_FP_KEY EXISTING_TENANT_CONTEXT_KEY EXISTING_TENANT_CONTEXT_KEY_ID
    EXISTING_BACKUP_KEY="$(env_value OPSC_BACKUP_ENCRYPTION_KEY)"
    if [ -z "$EXISTING_BACKUP_KEY" ] || [ "$EXISTING_BACKUP_KEY" = "change-me-generate-32-byte-base64-key" ]; then
      BACKUP_KEY="$(openssl rand -base64 32 | tr -d '\n')"
      if grep -q '^OPSC_BACKUP_ENCRYPTION_KEY=' .env.self-hosted; then
        sed -i "s|^OPSC_BACKUP_ENCRYPTION_KEY=.*|OPSC_BACKUP_ENCRYPTION_KEY=${BACKUP_KEY}|" .env.self-hosted
      else
        printf '\nOPSC_BACKUP_ENCRYPTION_KEY=%s\n' "$BACKUP_KEY" >> .env.self-hosted
      fi
      chmod 600 .env.self-hosted
      log "generated a dedicated AES-256-GCM backup key; store .env.self-hosted in separate secure offline storage"
    fi

    EXISTING_TOKEN_FP_KEY="$(env_value OPSC_TOKEN_FP_KEY)"
    if [ -z "$EXISTING_TOKEN_FP_KEY" ] || [ "$EXISTING_TOKEN_FP_KEY" = "change-me-generate-32-byte-hex-key" ]; then
      TOKEN_FP_KEY="$(openssl rand -hex 32)"
      if grep -q '^OPSC_TOKEN_FP_KEY=' .env.self-hosted; then
        sed -i "s|^OPSC_TOKEN_FP_KEY=.*|OPSC_TOKEN_FP_KEY=${TOKEN_FP_KEY}|" .env.self-hosted
      else
        printf '\nOPSC_TOKEN_FP_KEY=%s\n' "$TOKEN_FP_KEY" >> .env.self-hosted
      fi
      chmod 600 .env.self-hosted
      log "generated an independent 256-bit opaque-token fingerprint key; preserve it across all app replicas and offline recovery copies"
    fi

    EXISTING_TENANT_CONTEXT_KEY="$(env_value OPSC_TENANT_CONTEXT_HMAC_KEY)"
    if [ -z "$EXISTING_TENANT_CONTEXT_KEY" ] || [ "$EXISTING_TENANT_CONTEXT_KEY" = "change-me-generate-32-byte-hex-key" ]; then
      TENANT_CONTEXT_KEY="$(openssl rand -hex 32)"
      if grep -q '^OPSC_TENANT_CONTEXT_HMAC_KEY=' .env.self-hosted; then
        sed -i "s|^OPSC_TENANT_CONTEXT_HMAC_KEY=.*|OPSC_TENANT_CONTEXT_HMAC_KEY=${TENANT_CONTEXT_KEY}|" .env.self-hosted
      else
        printf '\nOPSC_TENANT_CONTEXT_HMAC_KEY=%s\n' "$TENANT_CONTEXT_KEY" >> .env.self-hosted
      fi
      chmod 600 .env.self-hosted
      log "generated an independent 256-bit signed-tenant-context key; preserve it across app replicas and offline recovery copies"
    fi

    EXISTING_TENANT_CONTEXT_KEY_ID="$(env_value OPSC_TENANT_CONTEXT_KEY_ID)"
    if [ -z "$EXISTING_TENANT_CONTEXT_KEY_ID" ]; then
      printf '\nOPSC_TENANT_CONTEXT_KEY_ID=self-hosted-1\n' >> .env.self-hosted
      chmod 600 .env.self-hosted
      log "generated the signed-tenant-context key ID"
    fi
  fi
  ensure_tenant_context_key
  validate_env
}

wipe() {
  maintenance_lock
  require_docker
  validate_env
  [ "${1:-}" = "--yes" ] || fail "wipe deletes ALL data. Re-run with: ./install.sh --wipe --yes"
  compose down -v --remove-orphans
  log "wipe complete: containers stopped, volumes deleted"
}

# Encrypted paired backup/restore hooks are loaded below health_gate().

map_engine_gate() {
  # The Docker build runs the exact vendor command while npm is still present:
  #   npm run vendor:map-engines
  # Verify the resulting same-origin assets inside the final minimal app image.
  compose exec -T app node -e '
    const fs = require("node:fs");
    const root = "/app/web/vendor";
    const required = [
      "MANIFEST.json",
      "maplibre-gl/6.20.0/maplibre-gl.mjs",
      "maplibre-gl/6.20.0/maplibre-gl.css",
      "h3-js/4.2.1/dist/h3-js.es.mjs",
      "cesium/1.127.0/Build/Cesium/Cesium.js",
      "cesium/1.127.0/Build/Cesium/Widgets/widgets.css"
    ];
    const missing = required.filter(file => !fs.existsSync(require("node:path").join(root, file)));
    if (missing.length) {
      process.stderr.write("MAP_ENGINE_ASSETS_MISSING: " + missing.join(", ") + "\\n");
      process.exit(1);
    }
    const manifest = JSON.parse(fs.readFileSync(require("node:path").join(root, "MANIFEST.json"), "utf8"));
    for (const [name, version] of [["maplibre-gl","6.20.0"],["h3-js","4.2.1"],["cesium","1.127.0"]]) {
      if (!manifest.packages.some(pkg => pkg.name === name && pkg.version === version && pkg.files.length > 0)) {
        throw new Error("MAP_ENGINE_MANIFEST_MISMATCH:" + name);
      }
    }
  ' || fail "pinned map engines are missing from the built app image"
  log "MAP_ENGINE_ASSETS_PASS: MapLibre 6.20.0, H3 4.2.1 and Cesium 1.127.0"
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
  printf '[install:FAIL] health gate did not pass within 120s — inspect: docker compose -f docker-compose.self-hosted.yml logs app\n' >&2
  return 1
}

source scripts/self-hosted-install-hooks.sh

case "${1:-install}" in
  --wipe) shift; wipe "${1:-}" ;;
  --backup) backup ;;
  --restore) restore "${2:-}" "${3:-}" ;;
  --recover-restore) recover_restore ;;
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
    ready_gate
    log "B3 health gate OK in $(( $(date +%s) - B3_START ))s"
    map_engine_gate
    log "TOTAL $(( $(date +%s) - START_TS ))s"
    log "next: create your organization (real data, no demo rows):"
    log "  docker compose --env-file .env.self-hosted -f docker-compose.self-hosted.yml exec app node scripts/bootstrap.js"
    log "backup/restore/recovery/wipe: ./install.sh --backup | --restore FILE.bundle.aesgcm --yes | --recover-restore | --wipe --yes"
    ;;
  *) fail "unknown option: $1" ;;
esac
