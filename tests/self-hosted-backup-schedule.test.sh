#!/usr/bin/env bash
set -Eeuo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
RUNNER="$ROOT/backend/scripts/self-hosted-scheduled-backup.sh"
WATCHDOG="$ROOT/backend/scripts/self-hosted-backup-watchdog.sh"
ALERT="$ROOT/backend/scripts/self-hosted-backup-alert.sh"
INSTALLER="$ROOT/deploy/systemd/install-backup-schedule.sh"
HOOKS="$ROOT/backend/scripts/self-hosted-install-hooks.sh"
SYSTEMD="$ROOT/deploy/systemd"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
fail() { printf 'FAIL: %s\n' "$*" >&2; exit 1; }
pass() { printf 'PASS: %s\n' "$*"; }

for file in "$RUNNER" "$WATCHDOG" "$ALERT" "$INSTALLER" "$HOOKS"; do
  bash -n "$file" || fail "bash syntax: $file"
done
pass "all scheduler, alert, installer and restore-hook shell syntax"

grep -q 'OnFailure=opscore-backup-alert.service' "$SYSTEMD/opscore-backup.service" || fail "backup service has no failure notifier"
grep -q 'Persistent=true' "$SYSTEMD/opscore-backup.timer" || fail "backup timer is not persistent"
grep -q 'OnCalendar=hourly' "$SYSTEMD/opscore-backup-watchdog.timer" || fail "watchdog does not run hourly"
grep -q 'OnFailure=opscore-backup-alert.service' "$SYSTEMD/opscore-backup-watchdog.service" || fail "watchdog has no failure notifier"
! grep -q '^Environment=OPSC_BACKUP_MAX_AGE_HOURS=' "$SYSTEMD/opscore-backup-watchdog.service" || fail "watchdog threshold must come from the root-owned schedule config"
grep -q 'OPSC_BACKUP_SCHEDULE_REQUIRE_OFFHOST=true' "$INSTALLER" || fail "systemd installer does not default to mandatory off-host"
grep -q 'chown root:root "$CONFIG_FILE"' "$INSTALLER" || fail "schedule config is not forced to root ownership"
grep -q 'chmod 600 "$CONFIG_FILE"' "$INSTALLER" || fail "schedule config is not forced to mode 0600"
grep -q 'RESTORE_RTO_MILLISECONDS' "$HOOKS" || fail "restore command does not record RTO"
grep -q 'opscore-maintenance.lock' "$HOOKS" || fail "backup/restore shared maintenance lock missing"
for function_name in backup recover_restore restore; do
  awk -v target="$function_name" '
    $0 ~ "^" target "\\(\\) \\(" { found=1; remaining=5; next }
    found && remaining-- > 0 && $0 ~ /maintenance_lock/ { locked=1 }
    found && remaining <= 0 { exit }
    END { exit !(found && locked) }
  ' "$HOOKS" || fail "$function_name does not acquire the shared maintenance lock"
done
grep -A3 '^wipe() {' "$ROOT/install.sh" | grep -q 'maintenance_lock' || fail "wipe does not acquire the shared maintenance lock"
pass "systemd persistence, watchdog, failure notification and restore RTO contracts"

if command -v systemd-analyze >/dev/null 2>&1; then
  systemd-analyze calendar '*-*-* 02:00:00 UTC' >/dev/null || fail "daily UTC timer calendar is invalid"
  systemd-analyze calendar hourly >/dev/null || fail "hourly watchdog calendar is invalid"
  systemd-analyze verify \
    "$SYSTEMD/opscore-backup.service" \
    "$SYSTEMD/opscore-backup.timer" \
    "$SYSTEMD/opscore-backup-watchdog.service" \
    "$SYSTEMD/opscore-backup-watchdog.timer" \
    "$SYSTEMD/opscore-backup-alert.service" >/dev/null || fail "systemd unit verification failed"
  pass "systemd timer calendar and unit verification"
else
  printf 'SKIP: systemd-analyze is not installed in this runner\n'
fi

make_fake_install() {
  local mode="$1" rc="$2"
  mkdir -p "$TMP/project/backend/backups"
  cat > "$TMP/project/install.sh" <<'FAKE'
#!/usr/bin/env bash
set -eu
mkdir -p backend/backups
rm -f backend/backups/opscore-20261201T020000123456789.bundle.aesgcm
printf 'authenticated encrypted bundle fixture\n' > backend/backups/opscore-20261201T020000123456789.bundle.aesgcm
printf '[install:1s] BACKUP_BUNDLE_OK backups/opscore-20261201T020000123456789.bundle.aesgcm (64 encrypted bytes)\n'
FAKE
  case "$mode" in
    PASS)
      cat >> "$TMP/project/install.sh" <<'FAKE'
printf '%s\n' '{"status":"PASS","offHostBackup":{"status":"PASS"}}'
FAKE
      ;;
    LOCAL)
      cat >> "$TMP/project/install.sh" <<'FAKE'
printf '%s\n' '{"status":"PASS","offHostBackup":{"status":"NOT_CONFIGURED"}}'
FAKE
      ;;
    FAIL)
      cat >> "$TMP/project/install.sh" <<'FAKE'
printf '%s\n' '{"status":"FAIL","offHostBackup":{"status":"FAIL"}}'
FAKE
      ;;
    SYMLINK)
      cat >> "$TMP/project/install.sh" <<'FAKE'
ln -sf /etc/passwd backend/backups/opscore-20261201T020000123456789.bundle.aesgcm
printf '[install:1s] BACKUP_BUNDLE_OK backups/opscore-20261201T020000123456789.bundle.aesgcm (64 encrypted bytes)\n'
printf '%s\n' '{"status":"PASS","offHostBackup":{"status":"PASS"}}'
FAKE
      ;;
    TRAVERSAL)
      cat >> "$TMP/project/install.sh" <<'FAKE'
printf '[install:1s] BACKUP_BUNDLE_OK backups/opscore-../../outside.bundle.aesgcm (64 encrypted bytes)\n'
printf '%s\n' '{"status":"PASS","offHostBackup":{"status":"PASS"}}'
FAKE
      ;;
    *) fail "unknown fake mode" ;;
  esac
  printf 'exit %s\n' "$rc" >> "$TMP/project/install.sh"
  chmod 700 "$TMP/project/install.sh"
}

STATE="$TMP/state"
LOCK="$TMP/run/opscore-backup.lock"
mkdir -p "$TMP/project/backend"
make_fake_install PASS 0
env OPSCORE_ROOT="$TMP/project" OPSC_BACKUP_STATE_DIR="$STATE" OPSC_BACKUP_LOCK_FILE="$LOCK" \
  bash "$RUNNER" > "$TMP/first.log" 2>&1 || fail "scheduled external backup runner failed"
grep -q 'BACKUP_SCHEDULE_SUCCESS=true' "$TMP/first.log" || fail "scheduled success marker missing"
grep -q '^offhost_status=PASS$' "$STATE/last-success.env" || fail "external upload status not persisted"
grep -q '^observed_backup_gap_seconds=unknown$' "$STATE/last-success.env" || fail "first backup gap should be unknown"
grep -q '^artifact_sha256=[a-f0-9]\{64\}$' "$STATE/last-success.env" || fail "artifact digest not persisted"
pass "scheduled runner records a confirmed off-host artifact and first checkpoint"

# A present but malformed checkpoint must never be silently treated as a first run.
GOOD_CHECKPOINT="$TMP/last-success.good"
cp "$STATE/last-success.env" "$GOOD_CHECKPOINT"
printf 'last_success_epoch=not-a-timestamp\n' > "$STATE/last-success.env"
if env OPSCORE_ROOT="$TMP/project" OPSC_BACKUP_STATE_DIR="$STATE" OPSC_BACKUP_LOCK_FILE="$LOCK" bash "$RUNNER" > "$TMP/checkpoint-malformed.log" 2>&1; then
  fail "malformed previous checkpoint must fail closed"
fi
grep -q 'checkpoint timestamp is invalid' "$TMP/checkpoint-malformed.log" || fail "malformed checkpoint rejection reason missing"
grep -q '^last_success_epoch=not-a-timestamp$' "$STATE/last-success.env" || fail "malformed checkpoint was overwritten"
cp "$GOOD_CHECKPOINT" "$STATE/last-success.env"

# Symlinked checkpoint paths are rejected without following or replacing the target.
CHECKPOINT_TARGET="$TMP/last-success-target.env"
cp "$GOOD_CHECKPOINT" "$CHECKPOINT_TARGET"
rm "$STATE/last-success.env"
ln -s "$CHECKPOINT_TARGET" "$STATE/last-success.env"
if env OPSCORE_ROOT="$TMP/project" OPSC_BACKUP_STATE_DIR="$STATE" OPSC_BACKUP_LOCK_FILE="$LOCK" bash "$RUNNER" > "$TMP/checkpoint-symlink.log" 2>&1; then
  fail "symlinked previous checkpoint must fail closed"
fi
grep -q 'regular non-symlink file' "$TMP/checkpoint-symlink.log" || fail "symlinked checkpoint rejection reason missing"
[ -L "$STATE/last-success.env" ] || fail "symlinked checkpoint path was replaced"
cmp -s "$GOOD_CHECKPOINT" "$CHECKPOINT_TARGET" || fail "symlink target checkpoint was modified"
rm "$STATE/last-success.env"
cp "$GOOD_CHECKPOINT" "$STATE/last-success.env"
pass "malformed and symlinked previous checkpoints fail closed without losing the last recovery record"

LAST="$(sed -n 's/^last_success_epoch=//p' "$STATE/last-success.env")"
env OPSC_BACKUP_STATE_DIR="$STATE" OPSC_BACKUP_WATCHDOG_NOW_EPOCH="$LAST" bash "$WATCHDOG" > "$TMP/watchdog-pass.log" 2>&1 || fail "fresh checkpoint should pass watchdog"
grep -q 'BACKUP_FRESHNESS_PASS' "$TMP/watchdog-pass.log" || fail "watchdog pass marker missing"
if env OPSC_BACKUP_STATE_DIR="$STATE" OPSC_BACKUP_MAX_AGE_HOURS=26 OPSC_BACKUP_WATCHDOG_NOW_EPOCH="$((LAST + 27 * 3600))" bash "$WATCHDOG" > "$TMP/watchdog-fail.log" 2>&1; then
  fail "stale checkpoint must fail watchdog"
fi
grep -q 'missed backup threshold exceeded' "$TMP/watchdog-fail.log" || fail "stale checkpoint failure reason missing"
pass "watchdog accepts fresh state and rejects a checkpoint 27 hours old"

make_fake_install LOCAL 0
if env OPSCORE_ROOT="$TMP/project" OPSC_BACKUP_STATE_DIR="$STATE" OPSC_BACKUP_LOCK_FILE="$LOCK" \
  bash "$RUNNER" > "$TMP/local-default.log" 2>&1; then
  fail "local-only result must not be accepted by default"
fi
grep -q 'requires a confirmed off-host upload' "$TMP/local-default.log" || fail "mandatory off-host rejection reason missing"
PREVIOUS="$(sed -n 's/^last_success_epoch=//p' "$STATE/last-success.env")"
make_fake_install SYMLINK 0
if env OPSCORE_ROOT="$TMP/project" OPSC_BACKUP_STATE_DIR="$STATE" OPSC_BACKUP_LOCK_FILE="$LOCK" \
  bash "$RUNNER" > "$TMP/symlink.log" 2>&1; then
  fail "symlink artifact must be rejected"
fi
grep -q 'missing or a symlink' "$TMP/symlink.log" || fail "symlink artifact rejection reason missing"
make_fake_install TRAVERSAL 0
if env OPSCORE_ROOT="$TMP/project" OPSC_BACKUP_STATE_DIR="$STATE" OPSC_BACKUP_LOCK_FILE="$LOCK" \
  bash "$RUNNER" > "$TMP/traversal.log" 2>&1; then
  fail "path traversal artifact must be rejected"
fi
grep -q 'exact generated OpsCore backup format' "$TMP/traversal.log" || fail "path traversal rejection reason missing"
make_fake_install FAIL 17
if env OPSCORE_ROOT="$TMP/project" OPSC_BACKUP_STATE_DIR="$STATE" OPSC_BACKUP_LOCK_FILE="$LOCK" \
  bash "$RUNNER" > "$TMP/failure.log" 2>&1; then
  fail "backup process failure must propagate"
fi
CURRENT="$(sed -n 's/^last_success_epoch=//p' "$STATE/last-success.env")"
[ "$CURRENT" = "$PREVIOUS" ] || fail "failed backup overwrote last successful checkpoint"
pass "local-only, failed, symlinked and path-traversal artifacts never overwrite the last valid checkpoint"

if env OPSC_BACKUP_ALERT_WEBHOOK_URL="http://not-https.invalid/hook" bash "$ALERT" TEST_EVENT > "$TMP/alert-http.log" 2>&1; then
  fail "HTTP webhook must be rejected"
fi
grep -q 'must use HTTPS' "$TMP/alert-http.log" || fail "HTTP webhook rejection reason missing"
if env -u OPSC_BACKUP_ALERT_WEBHOOK_URL bash "$ALERT" TEST_EVENT > "$TMP/alert-missing.log" 2>&1; then
  fail "missing webhook must be explicit"
fi
grep -q 'webhook is not configured' "$TMP/alert-missing.log" || fail "missing webhook warning absent"
mkdir -p "$TMP/fake-bin"
cat > "$TMP/fake-bin/curl" <<'CURL'
#!/usr/bin/env bash
[ -z "${OPSC_BACKUP_ALERT_WEBHOOK_URL:-}" ] || exit 41
printf '%s\n' "$@" > "$OPSC_TEST_CURL_CAPTURE_ARGS"
CONFIG=""
while [ "$#" -gt 0 ]; do
  if [ "$1" = "--config" ]; then CONFIG="$2"; fi
  shift
done
[ -n "$CONFIG" ] && [ -f "$CONFIG" ] || exit 40
printf '%s\n' "$CONFIG" > "$OPSC_TEST_CURL_CONFIG_PATH"
stat -c '%a' "$CONFIG" > "$OPSC_TEST_CURL_CONFIG_MODE"
cat "$CONFIG" > "$OPSC_TEST_CURL_CONFIG_COPY"
CURL
chmod 700 "$TMP/fake-bin/curl"
env PATH="$TMP/fake-bin:$PATH" OPSC_TEST_CURL_CAPTURE_ARGS="$TMP/curl-args" \
  OPSC_TEST_CURL_CONFIG_PATH="$TMP/curl-config-path" OPSC_TEST_CURL_CONFIG_MODE="$TMP/curl-config-mode" \
  OPSC_TEST_CURL_CONFIG_COPY="$TMP/curl-config-copy" \
  OPSC_BACKUP_ALERT_WEBHOOK_URL="https://alerts.example.invalid/hook?token=secret" \
  bash "$ALERT" TEST_EVENT > "$TMP/alert-pass.log" 2>&1 || fail "HTTPS webhook notifier failed"
grep -q -- '--config' "$TMP/curl-args" || fail "curl must receive a private config file"
grep -q -- '--data-urlencode' "$TMP/curl-args" || fail "alert payload not URL-encoded"
! grep -q 'token=secret' "$TMP/curl-args" || fail "webhook token leaked to curl process arguments"
grep -q 'url = "https://alerts.example.invalid/hook?token=secret"' "$TMP/curl-config-copy" || fail "private curl config is missing the endpoint"
grep -q '^600$' "$TMP/curl-config-mode" || fail "private curl config mode must be 0600"
CONFIG_PATH="$(cat "$TMP/curl-config-path")"
[ ! -e "$CONFIG_PATH" ] || fail "private curl config file was not removed after delivery"
grep -q 'ALERT_DELIVERY_PASS' "$TMP/alert-pass.log" || fail "alert delivery pass marker missing"
! grep -q 'token=secret' "$TMP/alert-pass.log" || fail "webhook token leaked to notifier log"
pass "alert notifier keeps webhook token out of curl arguments/logs and removes its mode-0600 config"

printf 'SELF_HOSTED_BACKUP_SCHEDULE_ACCEPTANCE=PASS\n'
 "$STATE/last-success.env" || fail "malformed checkpoint was overwritten"
cp "$GOOD_CHECKPOINT" "$STATE/last-success.env"

# Symlinked checkpoint paths are rejected without following or replacing the target.
CHECKPOINT_TARGET="$TMP/last-success-target.env"
cp "$GOOD_CHECKPOINT" "$CHECKPOINT_TARGET"
ln -s "$CHECKPOINT_TARGET" "$STATE/last-success.env"
if env OPSCORE_ROOT="$TMP/project" OPSC_BACKUP_STATE_DIR="$STATE" OPSC_BACKUP_LOCK_FILE="$LOCK" \\
  bash "$RUNNER" > "$TMP/checkpoint-symlink.log" 2>&1; then
  fail "symlinked previous checkpoint must fail closed"
fi
grep -q 'regular non-symlink file' "$TMP/checkpoint-symlink.log" || fail "symlinked checkpoint rejection reason missing"
[ -L "$STATE/last-success.env" ] || fail "symlinked checkpoint path was replaced"
cmp -s "$GOOD_CHECKPOINT" "$CHECKPOINT_TARGET" || fail "symlink target checkpoint was modified"
rm "$STATE/last-success.env"
cp "$GOOD_CHECKPOINT" "$STATE/last-success.env"
pass "malformed and symlinked previous checkpoints fail closed without losing the last recovery record"

LAST="$(sed -n 's/^last_success_epoch=//p' "$STATE/last-success.env")"
env OPSC_BACKUP_STATE_DIR="$STATE" OPSC_BACKUP_WATCHDOG_NOW_EPOCH="$LAST" \
  bash "$WATCHDOG" > "$TMP/watchdog-pass.log" 2>&1 || fail "fresh checkpoint should pass watchdog"
grep -q 'BACKUP_FRESHNESS_PASS' "$TMP/watchdog-pass.log" || fail "watchdog pass marker missing"
if env OPSC_BACKUP_STATE_DIR="$STATE" OPSC_BACKUP_MAX_AGE_HOURS=26 \
  OPSC_BACKUP_WATCHDOG_NOW_EPOCH="$((LAST + 27 * 3600))" bash "$WATCHDOG" > "$TMP/watchdog-fail.log" 2>&1; then
  fail "stale checkpoint must fail watchdog"
fi
grep -q 'missed backup threshold exceeded' "$TMP/watchdog-fail.log" || fail "stale checkpoint failure reason missing"
pass "watchdog accepts fresh state and rejects a checkpoint 27 hours old"

make_fake_install LOCAL 0
if env OPSCORE_ROOT="$TMP/project" OPSC_BACKUP_STATE_DIR="$STATE" OPSC_BACKUP_LOCK_FILE="$LOCK" \
  bash "$RUNNER" > "$TMP/local-default.log" 2>&1; then
  fail "local-only result must not be accepted by default"
fi
grep -q 'requires a confirmed off-host upload' "$TMP/local-default.log" || fail "mandatory off-host rejection reason missing"
PREVIOUS="$(sed -n 's/^last_success_epoch=//p' "$STATE/last-success.env")"
make_fake_install SYMLINK 0
if env OPSCORE_ROOT="$TMP/project" OPSC_BACKUP_STATE_DIR="$STATE" OPSC_BACKUP_LOCK_FILE="$LOCK" \
  bash "$RUNNER" > "$TMP/symlink.log" 2>&1; then
  fail "symlink artifact must be rejected"
fi
grep -q 'missing or a symlink' "$TMP/symlink.log" || fail "symlink artifact rejection reason missing"
make_fake_install TRAVERSAL 0
if env OPSCORE_ROOT="$TMP/project" OPSC_BACKUP_STATE_DIR="$STATE" OPSC_BACKUP_LOCK_FILE="$LOCK" \
  bash "$RUNNER" > "$TMP/traversal.log" 2>&1; then
  fail "path traversal artifact must be rejected"
fi
grep -q 'exact generated OpsCore backup format' "$TMP/traversal.log" || fail "path traversal rejection reason missing"
make_fake_install FAIL 17
if env OPSCORE_ROOT="$TMP/project" OPSC_BACKUP_STATE_DIR="$STATE" OPSC_BACKUP_LOCK_FILE="$LOCK" \
  bash "$RUNNER" > "$TMP/failure.log" 2>&1; then
  fail "backup process failure must propagate"
fi
CURRENT="$(sed -n 's/^last_success_epoch=//p' "$STATE/last-success.env")"
[ "$CURRENT" = "$PREVIOUS" ] || fail "failed backup overwrote last successful checkpoint"
pass "local-only, failed, symlinked and path-traversal artifacts never overwrite the last valid checkpoint"

if env OPSC_BACKUP_ALERT_WEBHOOK_URL="http://not-https.invalid/hook" bash "$ALERT" TEST_EVENT > "$TMP/alert-http.log" 2>&1; then
  fail "HTTP webhook must be rejected"
fi
grep -q 'must use HTTPS' "$TMP/alert-http.log" || fail "HTTP webhook rejection reason missing"
if env -u OPSC_BACKUP_ALERT_WEBHOOK_URL bash "$ALERT" TEST_EVENT > "$TMP/alert-missing.log" 2>&1; then
  fail "missing webhook must be explicit"
fi
grep -q 'webhook is not configured' "$TMP/alert-missing.log" || fail "missing webhook warning absent"
mkdir -p "$TMP/fake-bin"
cat > "$TMP/fake-bin/curl" <<'CURL'
#!/usr/bin/env bash
[ -z "${OPSC_BACKUP_ALERT_WEBHOOK_URL:-}" ] || exit 41
printf '%s\n' "$@" > "$OPSC_TEST_CURL_CAPTURE_ARGS"
CONFIG=""
while [ "$#" -gt 0 ]; do
  if [ "$1" = "--config" ]; then CONFIG="$2"; fi
  shift
done
[ -n "$CONFIG" ] && [ -f "$CONFIG" ] || exit 40
printf '%s\n' "$CONFIG" > "$OPSC_TEST_CURL_CONFIG_PATH"
stat -c '%a' "$CONFIG" > "$OPSC_TEST_CURL_CONFIG_MODE"
cat "$CONFIG" > "$OPSC_TEST_CURL_CONFIG_COPY"
CURL
chmod 700 "$TMP/fake-bin/curl"
env PATH="$TMP/fake-bin:$PATH" OPSC_TEST_CURL_CAPTURE_ARGS="$TMP/curl-args" \
  OPSC_TEST_CURL_CONFIG_PATH="$TMP/curl-config-path" OPSC_TEST_CURL_CONFIG_MODE="$TMP/curl-config-mode" \
  OPSC_TEST_CURL_CONFIG_COPY="$TMP/curl-config-copy" \
  OPSC_BACKUP_ALERT_WEBHOOK_URL="https://alerts.example.invalid/hook?token=secret" \
  bash "$ALERT" TEST_EVENT > "$TMP/alert-pass.log" 2>&1 || fail "HTTPS webhook notifier failed"
grep -q -- '--config' "$TMP/curl-args" || fail "curl must receive a private config file"
grep -q -- '--data-urlencode' "$TMP/curl-args" || fail "alert payload not URL-encoded"
! grep -q 'token=secret' "$TMP/curl-args" || fail "webhook token leaked to curl process arguments"
grep -q 'url = "https://alerts.example.invalid/hook?token=secret"' "$TMP/curl-config-copy" || fail "private curl config is missing the endpoint"
grep -q '^600$' "$TMP/curl-config-mode" || fail "private curl config mode must be 0600"
CONFIG_PATH="$(cat "$TMP/curl-config-path")"
[ ! -e "$CONFIG_PATH" ] || fail "private curl config file was not removed after delivery"
grep -q 'ALERT_DELIVERY_PASS' "$TMP/alert-pass.log" || fail "alert delivery pass marker missing"
! grep -q 'token=secret' "$TMP/alert-pass.log" || fail "webhook token leaked to notifier log"
pass "alert notifier keeps webhook token out of curl arguments/logs and removes its mode-0600 config"

printf 'SELF_HOSTED_BACKUP_SCHEDULE_ACCEPTANCE=PASS\n'
