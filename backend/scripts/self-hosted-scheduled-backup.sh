#!/usr/bin/env bash
set -Eeuo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="${OPSCORE_ROOT:-$(cd "$SCRIPT_DIR/../.." && pwd)}"
STATE_DIR="${OPSC_BACKUP_STATE_DIR:-/var/lib/opscore-backup}"
LOCK_FILE="${OPSC_BACKUP_LOCK_FILE:-/run/lock/opscore-backup-schedule.lock}"
fail() { printf '[opscore-backup-schedule:FAIL] %s\n' "$*" >&2; exit 1; }
command -v flock >/dev/null 2>&1 || fail "flock is required (util-linux)"
command -v sha256sum >/dev/null 2>&1 || fail "sha256sum is required"
[ -d "$ROOT" ] || fail "OPSCORE_ROOT does not exist"
[ -x "$ROOT/install.sh" ] || fail "install.sh is missing or not executable"
[ ! -L "$STATE_DIR" ] || fail "state directory is a symlink"
mkdir -p "$STATE_DIR" "$(dirname "$LOCK_FILE")"
[ ! -L "$STATE_DIR" ] || fail "state directory became a symlink during setup"
chmod 700 "$STATE_DIR"
[ ! -L "$LOCK_FILE" ] || fail "scheduler lock path is a symlink"
umask 077
exec 9>"$LOCK_FILE"
if ! flock -n 9; then
  printf '[opscore-backup-schedule:SKIP] another scheduled backup owns the lock\n'
  exit 75
fi
STATE_FILE="$STATE_DIR/last-success.env"
PREVIOUS_SUCCESS=""
if [ -e "$STATE_FILE" ] || [ -L "$STATE_FILE" ]; then
  [ -f "$STATE_FILE" ] && [ ! -L "$STATE_FILE" ] ||
    fail "last-success checkpoint must be a regular non-symlink file; refusing to reset recovery history"
  CHECKPOINT_ENTRY_COUNT="$(grep -c '^last_success_epoch=' "$STATE_FILE" || true)"
  [ "$CHECKPOINT_ENTRY_COUNT" = "1" ] ||
    fail "last-success checkpoint is malformed; refusing to reset recovery history"
  PREVIOUS_SUCCESS="$(sed -n 's/^last_success_epoch=//p' "$STATE_FILE")"
  [[ "$PREVIOUS_SUCCESS" =~ ^[0-9]{1,12}$ ]] ||
    fail "last-success checkpoint timestamp is invalid; refusing to reset recovery history"
fi
LOG_FILE="$(mktemp "$STATE_DIR/backup-run.XXXXXX.log")"
START_EPOCH="$(date -u +%s)"
trap 'rm -f "$LOG_FILE"' EXIT
printf '[opscore-backup-schedule] started_at=%s start_epoch=%s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$START_EPOCH"
set +e
(cd "$ROOT" && ./install.sh --backup) 2>&1 | tee "$LOG_FILE"
BACKUP_RC="${PIPESTATUS[0]}"
set -e
END_EPOCH="$(date -u +%s)"
DURATION_SECONDS="$((END_EPOCH - START_EPOCH))"
if [ "$BACKUP_RC" -ne 0 ]; then
  printf '[opscore-backup-schedule:FAIL] backup command exit=%s duration_seconds=%s; last successful checkpoint retained\n' "$BACKUP_RC" "$DURATION_SECONDS" >&2
  printf 'last_failure_epoch=%s\nlast_failure_exit=%s\n' "$END_EPOCH" "$BACKUP_RC" > "$STATE_DIR/last-failure.env"
  chmod 600 "$STATE_DIR/last-failure.env"
  # Observability contract (item 181): publish the failure to the state file the
  # textfile exporter reads. Never let a state write failure mask the real exit code.
  if [ -n "${OPSC_BACKUP_STATE_FILE:-}" ] && command -v node >/dev/null 2>&1; then
    node "$ROOT/backend/scripts/ops-state.js" backup-failure --file "$OPSC_BACKUP_STATE_FILE" --code "SCHEDULE_EXIT_$BACKUP_RC" ||
      printf '[opscore-backup-schedule:WARN] could not write the observability backup state\n' >&2
  fi
  exit "$BACKUP_RC"
fi
RELATIVE_ARTIFACT="$(sed -nE 's/.*BACKUP_BUNDLE_OK (backups\/[^ ]+).*/\1/p' "$LOG_FILE" | tail -n 1)"
[ -n "$RELATIVE_ARTIFACT" ] || fail "backup command succeeded but did not report BACKUP_BUNDLE_OK"
case "$RELATIVE_ARTIFACT" in
  backups/opscore-[0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9]T[0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9].bundle.aesgcm) ;;
  *) fail "backup artifact name is not the exact generated OpsCore backup format" ;;
esac
BACKUP_DIR="$ROOT/backend/backups"
[ -d "$BACKUP_DIR" ] && [ ! -L "$BACKUP_DIR" ] || fail "backup directory is missing or a symlink"
ARTIFACT="$ROOT/backend/$RELATIVE_ARTIFACT"
[ -f "$ARTIFACT" ] && [ ! -L "$ARTIFACT" ] || fail "reported artifact is missing or a symlink"
command -v realpath >/dev/null 2>&1 || fail "realpath is required for artifact boundary verification"
BACKUP_DIR_REAL="$(realpath -e "$BACKUP_DIR")"
ARTIFACT_REAL="$(realpath -e "$ARTIFACT")"
case "$ARTIFACT_REAL" in
  "$BACKUP_DIR_REAL"/opscore-*.bundle.aesgcm) ;;
  *) fail "resolved backup artifact escaped the canonical backups directory" ;;
esac
ARTIFACT="$ARTIFACT_REAL"
BYTES="$(stat -c '%s' "$ARTIFACT")"
[ "$BYTES" -gt 0 ] || fail "reported backup artifact is empty"
SHA256="$(sha256sum "$ARTIFACT" | awk '{print $1}')"
[[ "$SHA256" =~ ^[a-f0-9]{64}$ ]] || fail "could not calculate artifact SHA-256"
if grep -q '"offHostBackup":{"status":"PASS"' "$LOG_FILE"; then
  OFFHOST_STATUS="PASS"
elif grep -q '"offHostBackup":{"status":"NOT_CONFIGURED"' "$LOG_FILE"; then
  OFFHOST_STATUS="NOT_CONFIGURED_LOCAL_ONLY"
else
  OFFHOST_STATUS="NOT_ATTESTED"
fi
REQUIRE_OFFHOST="${OPSC_BACKUP_SCHEDULE_REQUIRE_OFFHOST:-true}"
case "$REQUIRE_OFFHOST" in
  true|1|yes)
    [ "$OFFHOST_STATUS" = "PASS" ] || fail "scheduled backup requires a confirmed off-host upload; configure the real S3 destination or explicitly set OPSC_BACKUP_SCHEDULE_REQUIRE_OFFHOST=false for local-only operation"
    ;;
  false|0|no)
    [ "$OFFHOST_STATUS" = "PASS" ] || [ "$OFFHOST_STATUS" = "NOT_CONFIGURED_LOCAL_ONLY" ] || fail "off-host status is not attested"
    ;;
  *) fail "OPSC_BACKUP_SCHEDULE_REQUIRE_OFFHOST must be an explicit boolean" ;;
esac
BACKUP_GAP_SECONDS="unknown"
if [ -n "$PREVIOUS_SUCCESS" ]; then
  [ "$START_EPOCH" -ge "$PREVIOUS_SUCCESS" ] || fail "system clock moved backwards relative to last successful backup"
  BACKUP_GAP_SECONDS="$((START_EPOCH - PREVIOUS_SUCCESS))"
fi
STATE_TMP="$(mktemp "$STATE_DIR/last-success.XXXXXX")"
{
  printf 'last_success_epoch=%s\n' "$END_EPOCH"
  printf 'last_success_utc=%s\n' "$(date -u -d "@$END_EPOCH" +%Y-%m-%dT%H:%M:%SZ)"
  printf 'backup_started_epoch=%s\n' "$START_EPOCH"
  printf 'backup_duration_seconds=%s\n' "$DURATION_SECONDS"
  printf 'observed_backup_gap_seconds=%s\n' "$BACKUP_GAP_SECONDS"
  printf 'artifact_name=%s\n' "$(basename "$ARTIFACT")"
  printf 'artifact_bytes=%s\n' "$BYTES"
  printf 'artifact_sha256=%s\n' "$SHA256"
  printf 'offhost_status=%s\n' "$OFFHOST_STATUS"
} > "$STATE_TMP"
chmod 600 "$STATE_TMP"
sync -f "$STATE_TMP"
mv -f "$STATE_TMP" "$STATE_FILE"
sync -f "$STATE_DIR"
rm -f "$STATE_DIR/last-failure.env"
printf '[opscore-backup-schedule] BACKUP_SCHEDULE_SUCCESS=true\n'
printf '[opscore-backup-schedule] backup_duration_seconds=%s observed_backup_gap_seconds=%s\n' "$DURATION_SECONDS" "$BACKUP_GAP_SECONDS"
printf '[opscore-backup-schedule] artifact=%s bytes=%s sha256=%s offhost_status=%s\n' "$(basename "$ARTIFACT")" "$BYTES" "$SHA256" "$OFFHOST_STATUS"
printf '[opscore-backup-schedule] last_success_utc=%s\n' "$(date -u -d "@$END_EPOCH" +%Y-%m-%dT%H:%M:%SZ)"
# Observability contract (item 181): publish the verified success to the state file the
# textfile exporter reads, so OpscoreBackupStale reflects the real last successful run.
if [ -n "${OPSC_BACKUP_STATE_FILE:-}" ] && command -v node >/dev/null 2>&1; then
  node "$ROOT/backend/scripts/ops-state.js" backup-success --file "$OPSC_BACKUP_STATE_FILE" \
    --bytes "$BYTES" --duration-ms "$((DURATION_SECONDS * 1000))" --artifact "$(basename "$ARTIFACT")" ||
    printf '[opscore-backup-schedule:WARN] could not write the observability backup state\n' >&2
fi
