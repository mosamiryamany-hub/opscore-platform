#!/usr/bin/env bash
set -Eeuo pipefail
EVENT="${1:-BACKUP_OPERATION_FAILED}"
HOST="$(hostname 2>/dev/null || printf 'unknown-host')"
WHEN="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
WEBHOOK="${OPSC_BACKUP_ALERT_WEBHOOK_URL:-}"
printf '[opscore-backup-alert] event=%s host=%s time=%s\n' "$EVENT" "$HOST" "$WHEN"
if [ -z "$WEBHOOK" ]; then
  printf '[opscore-backup-alert:FAIL] webhook is not configured; monitor the failed systemd unit via journald\n' >&2
  exit 78
fi
case "$WEBHOOK" in https://*) ;; *) printf '[opscore-backup-alert:FAIL] webhook URL must use HTTPS\n' >&2; exit 78 ;; esac
command -v curl >/dev/null 2>&1 || { printf '[opscore-backup-alert:FAIL] curl is required\n' >&2; exit 127; }
MESSAGE="[OpsCore][CRITICAL] $EVENT | host=$HOST | utc=$WHEN"
if ! curl --proto '=https' --tlsv1.2 --fail --silent --show-error --max-time 15 \
  --output /dev/null --data-urlencode "text=$MESSAGE" "$WEBHOOK" >/dev/null 2>&1; then
  printf '[opscore-backup-alert:FAIL] webhook delivery failed; inspect the destination and network\n' >&2
  exit 1
fi
printf '[opscore-backup-alert] ALERT_DELIVERY_PASS\n'
