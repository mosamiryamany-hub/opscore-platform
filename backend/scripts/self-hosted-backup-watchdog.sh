#!/usr/bin/env bash
set -Eeuo pipefail
STATE_DIR="${OPSC_BACKUP_STATE_DIR:-/var/lib/opscore-backup}"
STATE_FILE="$STATE_DIR/last-success.env"
MAX_AGE_HOURS="${OPSC_BACKUP_MAX_AGE_HOURS:-26}"
NOW_EPOCH="${OPSC_BACKUP_WATCHDOG_NOW_EPOCH:-$(date -u +%s)}"
fail() { printf '[opscore-backup-watchdog:FAIL] %s\n' "$*" >&2; exit 1; }
[[ "$MAX_AGE_HOURS" =~ ^[1-9][0-9]{0,3}$ ]] || fail "OPSC_BACKUP_MAX_AGE_HOURS must be an integer from 1 to 9999"
[[ "$NOW_EPOCH" =~ ^[0-9]{1,12}$ ]] || fail "watchdog clock is invalid"
if [ ! -f "$STATE_FILE" ] || [ -L "$STATE_FILE" ]; then
  printf '[opscore-backup-watchdog:FAIL] no successful backup checkpoint exists\n' >&2
  exit 1
fi
LAST_SUCCESS="$(sed -n 's/^last_success_epoch=//p' "$STATE_FILE" | tail -n 1)"
[[ "$LAST_SUCCESS" =~ ^[0-9]{1,12}$ ]] || fail "last successful backup timestamp is invalid"
[ "$NOW_EPOCH" -ge "$LAST_SUCCESS" ] || fail "system clock is earlier than last successful backup"
AGE_SECONDS="$((NOW_EPOCH - LAST_SUCCESS))"
MAX_AGE_SECONDS="$((MAX_AGE_HOURS * 3600))"
if [ "$AGE_SECONDS" -gt "$MAX_AGE_SECONDS" ]; then
  printf '[opscore-backup-watchdog:FAIL] missed backup threshold exceeded age_seconds=%s max_age_seconds=%s\n' "$AGE_SECONDS" "$MAX_AGE_SECONDS" >&2
  exit 1
fi
printf '[opscore-backup-watchdog] BACKUP_FRESHNESS_PASS age_seconds=%s max_age_seconds=%s\n' "$AGE_SECONDS" "$MAX_AGE_SECONDS"
