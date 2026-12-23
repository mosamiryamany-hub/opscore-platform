#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

# Map runtime assets must be generated during the self-hosted image build and
# verified by install.sh; the final image intentionally contains no npm.
grep -Fq 'RUN npm run vendor:map-engines' "$ROOT/backend/docker/Dockerfile"
grep -Fq 'map_engine_gate' "$ROOT/install.sh"
grep -Fq 'MAP_ENGINE_ASSETS_PASS' "$ROOT/install.sh"
mkdir -p "$TMP/backend/scripts" "$TMP/backend/.secrets" "$TMP/docs/self-hosted" "$TMP/fakebin"
cp "$ROOT/install.sh" "$TMP/install.sh"
cp "$ROOT/docs/self-hosted/env.self-hosted.example" "$TMP/docs/self-hosted/env.self-hosted.example"

cat > "$TMP/backend/scripts/generate-self-hosted-db-certs.sh" <<'SH'
#!/bin/sh
set -eu
mkdir -p "$1"
touch "$1/postgres-server.crt" "$1/postgres-server.key" "$1/postgres-ca.crt"
SH
chmod +x "$TMP/backend/scripts/generate-self-hosted-db-certs.sh"
# The A1 boundary check reads the real compose file and the real validator.
cp "$ROOT/backend/docker-compose.self-hosted.yml" "$TMP/backend/docker-compose.self-hosted.yml"
cp "$ROOT/backend/scripts/assert-compose-secret-boundary.js" "$TMP/backend/scripts/assert-compose-secret-boundary.js"
cp "$ROOT/backend/scripts/self-hosted-install-hooks.sh" "$TMP/backend/scripts/self-hosted-install-hooks.sh"

cat > "$TMP/fakebin/docker" <<'SH'
#!/bin/sh
# Compose resolution consumed by the A1 secret-boundary check: a compliant model,
# so install.sh can prove the boundary end-to-end without a real daemon.
case "$*" in
  *"config --format json"*)
    cat <<'JSON'
{"services":{
 "db":{"environment":{"POSTGRES_SUPERUSER_PASSWORD":"x","OPSCORE_RUNTIME_PASSWORD":"x","OPSCORE_MIGRATOR_PASSWORD":"x","OPSCORE_WORKER_PASSWORD":"x"}},
 "migrate":{"environment":{"OPSC_MIGRATION_DATABASE_URL":"postgresql://opscore_migrator@db:5432/opscore"}},
 "app":{"environment":{"OPSC_DATABASE_URL":"postgresql://opscore_runtime@db:5432/opscore","OPSC_TOKEN_FP_KEY":"token-fingerprint-secret-fixture","OPSC_TENANT_CONTEXT_HMAC_KEY":"tenant-context-secret-fixture","OPSC_TENANT_CONTEXT_KEY_ID":"self-hosted-1"}},
 "webhook-worker":{"environment":{"DATABASE_URL":"postgresql://opscore_worker@db:5432/opscore","OPSC_TOKEN_FP_KEY":"token-fingerprint-secret-fixture","OPSC_TENANT_CONTEXT_HMAC_KEY":"tenant-context-secret-fixture","OPSC_TENANT_CONTEXT_KEY_ID":"self-hosted-1"}},
 "backup-tools":{"environment":{"OPSC_BACKUP_ENCRYPTION_KEY":"AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA="}},
 "caddy":{"environment":{"OPSCORE_PUBLIC_HOST":"localhost"}}}}
JSON
    ;;
esac
exit 0
SH
cat > "$TMP/fakebin/curl" <<'SH'
#!/bin/sh
printf '%s\n' "$*" >> "${CURL_ARGS_LOG:?}"
printf '{"status":"healthy"}\n'
SH
cat > "$TMP/fakebin/openssl" <<'SH'
#!/bin/sh
case "$*" in
  "base64 -d -A")
    cat >/dev/null
    printf '%s' '0123456789abcdef0123456789abcdef'
    ;;
  *"rand -hex 32"*)
    if [ -f "${CURL_ARGS_LOG}.hex-count" ]; then
      printf '%s' 'fedcba9876543210fedcba9876543210fedcba9876543210fedcba9876543210'
    else
      : > "${CURL_ARGS_LOG}.hex-count"
      printf '%s' '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef'
    fi
    ;;
  *"-base64"*)
    printf '%s' 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA='
    ;;
  *)
    printf '%s' '0123456789abcdef0123456789abcdef0123456789abcdef'
    ;;
esac
SH
chmod +x "$TMP/fakebin/docker" "$TMP/fakebin/curl" "$TMP/fakebin/openssl"
export PATH="$TMP/fakebin:$PATH"
export CURL_ARGS_LOG="$TMP/curl-args.log"

# A pre-existing template must be rejected rather than silently reused.
cp "$TMP/docs/self-hosted/env.self-hosted.example" "$TMP/backend/.env.self-hosted"
if (cd "$TMP" && ./install.sh) >/dev/null 2>&1; then
  echo "FAIL: installer accepted placeholder secrets" >&2
  exit 1
fi
[ "$(stat -c '%a' "$TMP/backend/.env.self-hosted")" = "600" ]

# Fresh generated secrets should pass the mocked install, and public TLS must not use -k.
rm -f "$TMP/backend/.env.self-hosted" "$CURL_ARGS_LOG.hex-count"
# The first run creates secrets, then must stop before Compose until the operator
# explicitly confirms the self-hosted migration target.
if (cd "$TMP" && ./install.sh) >"$TMP/migration-gate.log" 2>&1; then
  echo "FAIL: installer bypassed the self-hosted migration confirmation gate" >&2
  exit 1
fi
grep -q "OPSC_MIGRATION_ALLOW_SELF_HOSTED=1" "$TMP/migration-gate.log"
TOKEN_FP_KEY="$(sed -n 's/^OPSC_TOKEN_FP_KEY=//p' "$TMP/backend/.env.self-hosted")"
TENANT_CONTEXT_KEY="$(sed -n 's/^OPSC_TENANT_CONTEXT_HMAC_KEY=//p' "$TMP/backend/.env.self-hosted")"
TENANT_CONTEXT_KEY_ID="$(sed -n 's/^OPSC_TENANT_CONTEXT_KEY_ID=//p' "$TMP/backend/.env.self-hosted")"
[[ "$TOKEN_FP_KEY" =~ ^[a-fA-F0-9]{64}$ ]] || { echo "FAIL: installer did not generate token fingerprint key" >&2; exit 1; }
[[ "$TENANT_CONTEXT_KEY" =~ ^[a-fA-F0-9]{64}$ ]] || { echo "FAIL: installer did not generate signed tenant context key" >&2; exit 1; }
[ "$TENANT_CONTEXT_KEY" != "$TOKEN_FP_KEY" ] || { echo "FAIL: installer reused token fingerprint key for tenant context" >&2; exit 1; }
[ "$TENANT_CONTEXT_KEY_ID" = "self-hosted-1" ] || { echo "FAIL: installer did not set tenant context key ID" >&2; exit 1; }
sed -i \
  -e "s/^OPSC_MIGRATION_ALLOW_SELF_HOSTED=.*/OPSC_MIGRATION_ALLOW_SELF_HOSTED=1/" \
  -e "s/^OPSC_MIGRATION_CONFIRM_HOST=.*/OPSC_MIGRATION_CONFIRM_HOST=db/" \
  -e "s/^OPSC_MIGRATION_CONFIRM_DATABASE=.*/OPSC_MIGRATION_CONFIRM_DATABASE=opscore/" \
  "$TMP/backend/.env.self-hosted"
sed -i "s/^OPSCORE_PUBLIC_HOST=.*/OPSCORE_PUBLIC_HOST=buyer.example/" "$TMP/backend/.env.self-hosted"
: > "$CURL_ARGS_LOG"
(cd "$TMP" && ./install.sh) >/dev/null
if grep -Eq -- '(^| )-k( |$)' "$CURL_ARGS_LOG"; then
  echo "FAIL: public health check bypassed TLS verification" >&2
  exit 1
fi

# Local Caddy's development certificate may use -k only on loopback.
: > "$CURL_ARGS_LOG"
sed -i "s/^OPSCORE_PUBLIC_HOST=.*/OPSCORE_PUBLIC_HOST=localhost/" "$TMP/backend/.env.self-hosted"
(cd "$TMP" && ./install.sh) >/dev/null
grep -Eq -- '(^| )-k( |$)' "$CURL_ARGS_LOG"

# Restore must require explicit confirmation before any destructive command.
if (cd "$TMP" && ./install.sh --restore nonexistent.dump) >/dev/null 2>&1; then
  echo "FAIL: restore accepted without --yes" >&2
  exit 1
fi

echo "installer guard tests passed (Docker/Caddy are mocked; not a VPS E2E)"

# A1 negative control: reintroducing `env_file:` must make install.sh fail closed
# instead of silently handing every role password to every service.
printf '\n    env_file:\n      - .env.self-hosted\n' >> "$TMP/backend/docker-compose.self-hosted.yml"
if (cd "$TMP" && ./install.sh) >"$TMP/envfile-regression.log" 2>&1; then
  echo "FAIL: installer accepted a compose file that shares env_file between services" >&2
  exit 1
fi
grep -q "still uses env_file" "$TMP/envfile-regression.log" || {
  echo "FAIL: installer rejected the env_file regression for the wrong reason" >&2
  cat "$TMP/envfile-regression.log" >&2
  exit 1
}
echo "A1 negative control: env_file regression rejected"
