#!/usr/bin/env bash
# Item 80 regression: fresh install and every self-hosted restore/recovery start
# must provision the configured signed-RLS HMAC key before application health.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
HOOKS="$ROOT/backend/scripts/self-hosted-install-hooks.sh"
fail() { echo "FAIL: $*" >&2; exit 1; }

grep -q '^tenant_context_signing_values() {' "$HOOKS" || fail "signing config resolver missing"
grep -q '^provision_tenant_context_key() {' "$HOOKS" || fail "key provisioning function missing"
grep -q 'INSERT INTO opscore_security.context_hmac_keys' "$HOOKS" || fail "key row is not written"
grep -q 'not_before = EXCLUDED.not_before' "$HOOKS" || fail "restored future-dated key is not activated"
grep -q '^ready_gate() {' "$HOOKS" || fail "ready_gate missing"
[ "$(grep -c 'ready_gate' "$HOOKS")" -ge 5 ] || fail "restore/recovery paths do not all provision the key"
grep -qE '^    ready_gate$' "$ROOT/install.sh" || fail "fresh install does not provision the key"
grep -q '^ensure_tenant_context_key() {' "$ROOT/install.sh" || fail "fresh install does not create stable signing material"

TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
KEY="$(printf 'ab%.0s' $(seq 1 32))"
cat > "$TMP/run.sh" <<'SH'
set -euo pipefail
env_value() { case "$1" in OPSC_TENANT_CONTEXT_HMAC_KEY) echo "$K";; OPSC_TENANT_CONTEXT_KEY_ID) echo "$I";; OPSC_TENANT_CONTEXT_KEY_JSON) echo "$J";; POSTGRES_DB) echo opscore;; esac; }
compose() { printf '%s\n' "$*" > "$TMP/argv"; cat > "$TMP/stdin"; }
log() { :; }; fail() { exit 9; }; health_gate() { echo HEALTH >> "$TMP/argv"; }
source "$HOOKS"
ready_gate
SH
K="$KEY" I="self-hosted-1" J="" HOOKS="$HOOKS" TMP="$TMP" bash "$TMP/run.sh" || fail "valid split key not provisioned"
grep -q "VALUES ('self-hosted-1', decode('$KEY','hex')" "$TMP/stdin" || fail "SQL did not carry configured key"
! grep -q "$KEY" "$TMP/argv" || fail "key material leaked into process arguments"
grep -q HEALTH "$TMP/argv" || fail "health gate not run after provisioning"
J="{\"secret_hex\":\"$KEY\",\"key_id\":\"json-key-1\"}" K="" I="" HOOKS="$HOOKS" TMP="$TMP" bash "$TMP/run.sh" || fail "valid JSON key not provisioned"
grep -q "VALUES ('json-key-1', decode('$KEY','hex')" "$TMP/stdin" || fail "JSON key was not used"
if K="not-hex" I="self-hosted-1" J="" HOOKS="$HOOKS" TMP="$TMP" bash "$TMP/run.sh" 2>/dev/null; then fail "invalid key accepted"; fi
if K="$KEY" I="x'; DROP TABLE users; --" J="" HOOKS="$HOOKS" TMP="$TMP" bash "$TMP/run.sh" 2>/dev/null; then fail "unsafe key id accepted"; fi
echo "PASS: self-hosted tenant-context key provisioning"
