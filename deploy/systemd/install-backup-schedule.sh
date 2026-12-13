#!/usr/bin/env bash
set -Eeuo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
UNIT_DIR="/etc/systemd/system"
CONFIG_DIR="/etc/opscore"
CONFIG_FILE="$CONFIG_DIR/backup-schedule.env"

fail() { printf '[opscore-backup-schedule-install:FAIL] %s\n' "$*" >&2; exit 1; }
[ "$(id -u)" -eq 0 ] || fail "run this installer as root"
command -v systemctl >/dev/null 2>&1 || fail "systemd/systemctl is required"
command -v install >/dev/null 2>&1 || fail "install is required"
[ -f "$ROOT/backend/.env.self-hosted" ] || fail "backend/.env.self-hosted is missing; install OpsCore first"

env_value() {
  local KEY="$1"
  sed -n "s/^${KEY}=//p" "$ROOT/backend/.env.self-hosted" | tail -n 1
}
[ "$(env_value OPSC_OFFHOST_BACKUP_REQUIRED)" = "true" ] ||
  fail "scheduled commercial backups require OPSC_OFFHOST_BACKUP_REQUIRED=true in backend/.env.self-hosted"
[ -n "$(env_value OPSC_OFFHOST_S3_PROVIDER)" ] || fail "OPSC_OFFHOST_S3_PROVIDER is missing"
[ -n "$(env_value OPSC_OFFHOST_S3_BUCKET)" ] || fail "OPSC_OFFHOST_S3_BUCKET is missing"
[ -n "$(env_value OPSC_OFFHOST_S3_RETENTION_DAYS)" ] || fail "OPSC_OFFHOST_S3_RETENTION_DAYS is missing"
[ -n "$(env_value OPSC_OFFHOST_S3_OBJECT_LOCK_MODE)" ] || fail "OPSC_OFFHOST_S3_OBJECT_LOCK_MODE is missing"

install -d -o root -g root -m 0700 "$CONFIG_DIR"
if [ ! -e "$CONFIG_FILE" ]; then
  TMP="$(mktemp "$CONFIG_DIR/backup-schedule.XXXXXX")"
  {
    printf 'OPSCORE_ROOT="%s"\n' "$ROOT"
    printf 'OPSC_BACKUP_SCHEDULE_REQUIRE_OFFHOST=true\n'
    printf 'OPSC_BACKUP_MAX_AGE_HOURS=26\n'
    printf 'OPSC_BACKUP_ALERT_WEBHOOK_URL=\n'
  } > "$TMP"
  chown root:root "$TMP"
  chmod 600 "$TMP"
  mv "$TMP" "$CONFIG_FILE"
else
  [ -f "$CONFIG_FILE" ] && [ ! -L "$CONFIG_FILE" ] || fail "$CONFIG_FILE must be a regular non-symlink file"
  if ! grep -Fxq "OPSCORE_ROOT=\"$ROOT\"" "$CONFIG_FILE"; then
    fail "$CONFIG_FILE exists but OPSCORE_ROOT does not match this checkout; review it manually rather than overwriting operator configuration"
  fi
fi
# Tighten an existing operator-owned file without replacing its contents.
chown root:root "$CONFIG_FILE"
chmod 600 "$CONFIG_FILE"

for UNIT in \
  opscore-backup.service \
  opscore-backup.timer \
  opscore-backup-watchdog.service \
  opscore-backup-watchdog.timer \
  opscore-backup-alert@.service; do
  install -o root -g root -m 0644 "$SCRIPT_DIR/$UNIT" "$UNIT_DIR/$UNIT"
done
install -d -o root -g root -m 0700 /var/lib/opscore-backup
chmod 700 /var/lib/opscore-backup
systemctl daemon-reload

printf '[opscore-backup-schedule-install] units installed; timers are NOT enabled automatically\n'
printf '[opscore-backup-schedule-install] edit %s and set OPSC_BACKUP_ALERT_WEBHOOK_URL to an HTTPS form-webhook endpoint\n' "$CONFIG_FILE"
printf '[opscore-backup-schedule-install] verify the endpoint and perform the first one-shot backup before enabling timers:\n'
printf '  systemctl start opscore-backup.service\n'
printf '  systemctl status opscore-backup.service\n'
printf '  systemctl enable --now opscore-backup.timer opscore-backup-watchdog.timer\n'
printf "%s\n" "[opscore-backup-schedule-install] review logs with: journalctl -u opscore-backup.service -u opscore-backup-watchdog.service -u 'opscore-backup-alert@*'"
