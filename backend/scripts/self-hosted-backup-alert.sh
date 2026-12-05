#!/usr/bin/env bash
set -Eeuo pipefail

EVENT="${1:-BACKUP_OPERATION_FAILED}"
HOST="$(hostname 2>/dev/null || printf 'unknown-host')"
WHEN="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
WEBHOOK="${OPSC_BACKUP_ALERT_WEBHOOK_URL:-}"
unset OPSC_BACKUP_ALERT_WEBHOOK_URL

fail() { printf '[opscore-backup-alert:FAIL] %s\n' "$*" >&2; exit 1; }
printf '[opscore-backup-alert] event=%s host=%s time=%s\n' "$EVENT" "$HOST" "$WHEN"
[ -n "$WEBHOOK" ] || fail "webhook is not configured; monitor the failed systemd unit via journald"
case "$WEBHOOK" in https://*) ;; *) fail "webhook URL must use HTTPS" ;; esac
case "$WEBHOOK" in *$'\n'*|*$'\r'*) fail "webhook URL contains forbidden line breaks" ;; esac
command -v curl >/dev/null 2>&1 || fail "curl is required for webhook delivery"

CURL_CONFIG="$(mktemp "${TMPDIR:-/tmp}/opscore-backup-alert.XXXXXX")"
chmod 600 "$CURL_CONFIG"
cleanup() { rm -f "$CURL_CONFIG"; }
trap cleanup EXIT
ESCAPED_WEBHOOK="${WEBHOOK//\\/\\\\}"
ESCAPED_WEBHOOK="${ESCAPED_WEBHOOK//\"/\\\"}"
printf 'url = "%s"\nproto = "=https"\ntlsv1.2\nfail\nsilent\nshow-error\nmax-time = 15\noutput = "/dev/null"\n' \
  "$ESCAPED_WEBHOOK" > "$CURL_CONFIG"
chmod 600 "$CURL_CONFIG"

SAFE_EVENT="$(printf '%s' "$EVENT" | tr -cd 'A-Za-z0-9._-')"
[ -n "$SAFE_EVENT" ] || SAFE_EVENT="BACKUP_OPERATION_FAILED"
SAFE_HOST="$(printf '%s' "$HOST" | tr -cd 'A-Za-z0-9._-')"
[ -n "$SAFE_HOST" ] || SAFE_HOST="unknown-host"
MESSAGE="[OpsCore][CRITICAL] $SAFE_EVENT | host=$SAFE_HOST | utc=$WHEN"

if ! curl --config "$CURL_CONFIG" --data-urlencode "text=$MESSAGE" >/dev/null 2>&1; then
  fail "webhook delivery failed; inspect the destination and network from the host"
fi
printf '[opscore-backup-alert] ALERT_DELIVERY_PASS\n'
