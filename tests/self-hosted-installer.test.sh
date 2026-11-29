#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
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

cat > "$TMP/fakebin/docker" <<'SH'
#!/bin/sh
exit 0
SH
cat > "$TMP/fakebin/curl" <<'SH'
#!/bin/sh
printf '%s\n' "$*" >> "${CURL_ARGS_LOG:?}"
printf '{"status":"healthy"}\n'
SH
cat > "$TMP/fakebin/openssl" <<'SH'
#!/bin/sh
printf '0123456789abcdef0123456789abcdef0123456789abcdef\n'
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
rm -f "$TMP/backend/.env.self-hosted"
# The first run creates secrets, then must stop before Compose until the operator
# explicitly confirms the self-hosted migration target.
if (cd "$TMP" && ./install.sh) >"$TMP/migration-gate.log" 2>&1; then
  echo "FAIL: installer bypassed the self-hosted migration confirmation gate" >&2
  exit 1
fi
grep -q "OPSC_MIGRATION_ALLOW_SELF_HOSTED=1" "$TMP/migration-gate.log"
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
