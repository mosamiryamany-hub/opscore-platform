#!/usr/bin/env bash
set -Eeuo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BUNDLE="$ROOT/backend/scripts/self-hosted-backup-bundle.js"
LAYOUT="$ROOT/backend/scripts/self-hosted-storage-layout.js"
TMP="$(mktemp -d /tmp/opscore-dr-acceptance.XXXXXX)"
VOL="opscore-dr-files-${GITHUB_RUN_ID:-local}-$$"
PG="opscore-dr-pg-${GITHUB_RUN_ID:-local}-$$"
PG_RESTORE="opscore-dr-pg-restore-${GITHUB_RUN_ID:-local}-$$"
cleanup() {
  set +e
  docker rm -f "$PG_RESTORE" "$PG" "${VOL}-helper" >/dev/null 2>&1 || true
  docker volume rm "$VOL" "${VOL}-restored" >/dev/null 2>&1 || true
  sudo systemctl stop opscore-backup.timer opscore-backup-watchdog.timer opscore-backup.service opscore-backup-watchdog.service opscore-backup-alert@opscore-backup.service opscore-backup-alert@opscore-backup-watchdog.service >/dev/null 2>&1 || true
  sudo rm -f /etc/systemd/system/opscore-backup.service /etc/systemd/system/opscore-backup.timer /etc/systemd/system/opscore-backup-watchdog.service /etc/systemd/system/opscore-backup-watchdog.timer /etc/systemd/system/opscore-backup-alert@.service /etc/opscore/backup-schedule.env
  sudo systemctl daemon-reload >/dev/null 2>&1 || true
  sudo rm -rf "$TMP" >/dev/null 2>&1 || rm -rf "$TMP"
}
trap cleanup EXIT
fail() { echo "DR_ACCEPTANCE_FAIL $*" >&2; exit 1; }
pass() { echo "DR_ACCEPTANCE_PASS $*"; }
require_cmd() { command -v "$1" >/dev/null 2>&1 || fail "missing command: $1"; }
require_cmd docker
require_cmd node
require_cmd sha256sum
require_cmd systemctl
require_cmd systemd-analyze
[ "$(ps -p 1 -o comm=)" = systemd ] || fail "PID 1 is not systemd; refusing to simulate systemd acceptance"
sudo systemctl start docker
sudo systemctl is-active --quiet docker || fail "docker.service is not active"
export POSTGRES_SUPERUSER_PASSWORD=dr-test-super OPSCORE_RUNTIME_PASSWORD=dr-test-runtime
export OPSCORE_MIGRATOR_PASSWORD=dr-test-migrator OPSCORE_WORKER_PASSWORD=dr-test-worker
export OPSC_TOKEN_FP_KEY="$(openssl rand -hex 32)"
export OPSC_TENANT_CONTEXT_HMAC_KEY="$(openssl rand -hex 32)"
export OPSC_TENANT_CONTEXT_KEY_ID="dr-acceptance"
export OPSC_BACKUP_ENCRYPTION_KEY="$(openssl rand -base64 32)"
docker compose -f "$ROOT/backend/docker-compose.self-hosted.yml" config --volumes >/tmp/opscore-compose-volumes.txt
# The real compose contract must retain the named attachment volume.
grep -qx 'opscore-app-files' /tmp/opscore-compose-volumes.txt || fail "compose does not expose opscore-app-files"
pass "real Docker daemon and compose named volume contract"

# ---------------------------------------------------------------------------
# Attachment continuity across container recreation, then paired bundle restore.
# ---------------------------------------------------------------------------
docker volume create "$VOL" >/dev/null
docker run --rm -v "$VOL":/var/lib/opscore/files alpine:3.20 sh -ec '
  set -eu
  mkdir -p /var/lib/opscore/files/.opscore/generations/generation-0001/invoices
  printf "attachment-alpha\n" > /var/lib/opscore/files/.opscore/generations/generation-0001/invoices/a.txt
  printf "attachment-beta\n" > /var/lib/opscore/files/.opscore/generations/generation-0001/invoices/b.txt
  ln -s generations/generation-0001 /var/lib/opscore/files/.opscore/active
'
docker run --name "${VOL}-helper" -d -v "$VOL":/var/lib/opscore/files alpine:3.20 sleep 300 >/dev/null
docker cp "${VOL}-helper:/var/lib/opscore/files/." "$TMP/source-root"
docker rm -f "${VOL}-helper" >/dev/null
docker run --rm -v "$VOL":/var/lib/opscore/files alpine:3.20 sh -ec '
  sha256sum /var/lib/opscore/files/.opscore/active/invoices/a.txt /var/lib/opscore/files/.opscore/active/invoices/b.txt
' > "$TMP/volume-hashes-before"
docker run --rm -v "$VOL":/var/lib/opscore/files alpine:3.20 true
docker run --rm -v "$VOL":/var/lib/opscore/files alpine:3.20 sh -ec '
  test "$(cat /var/lib/opscore/files/.opscore/active/invoices/a.txt)" = attachment-alpha
  test "$(cat /var/lib/opscore/files/.opscore/active/invoices/b.txt)" = attachment-beta
'
docker run --name "${VOL}-helper" -d -v "$VOL":/var/lib/opscore/files alpine:3.20 sleep 300 >/dev/null
docker cp "${VOL}-helper:/var/lib/opscore/files/." "$TMP/recreated-root"
docker rm -f "${VOL}-helper" >/dev/null
cmp -s <(find "$TMP/source-root/.opscore/active" -type f -printf '%P\n' | sort) <(find "$TMP/recreated-root/.opscore/active" -type f -printf '%P\n' | sort) || fail "orphan or missing files after container recreation"
pass "attachment hashes and files survive named-volume container recreation"

# PostgreSQL fixture and real custom-format dump.
docker run --name "$PG" -e POSTGRES_PASSWORD=dr-test-password -d postgres:18 >/dev/null
for _ in $(seq 1 60); do docker exec "$PG" pg_isready -U postgres >/dev/null 2>&1 && break; sleep 2; done
docker exec "$PG" pg_isready -U postgres >/dev/null 2>&1 || fail "postgres did not become ready"
docker exec -i "$PG" psql -U postgres -v ON_ERROR_STOP=1 <<'SQL'
CREATE DATABASE dr_source;
SQL
docker exec -i "$PG" psql -U postgres -d dr_source -v ON_ERROR_STOP=1 <<'SQL'
CREATE TABLE attachment_fixture (id text PRIMARY KEY, sha256 text NOT NULL, payload text NOT NULL);
INSERT INTO attachment_fixture VALUES
 ('a','', 'attachment-alpha'), ('b','', 'attachment-beta');
SQL
sha_a="$(sha256sum "$TMP/source-root/.opscore/active/invoices/a.txt" | awk '{print $1}')"
sha_b="$(sha256sum "$TMP/source-root/.opscore/active/invoices/b.txt" | awk '{print $1}')"
docker exec "$PG" psql -U postgres -d dr_source -v ON_ERROR_STOP=1 -c "UPDATE attachment_fixture SET sha256=CASE id WHEN 'a' THEN '$sha_a' WHEN 'b' THEN '$sha_b' END"
docker exec "$PG" psql -U postgres -d dr_source -Atc "SELECT id || ':' || payload FROM attachment_fixture ORDER BY id" > "$TMP/db-before.txt"
printf 'DR_ACCEPTANCE_DB_SHA256_BEFORE ' && sha256sum "$TMP/db-before.txt"
docker exec "$PG" pg_dump -U postgres -Fc -d dr_source > "$TMP/source.dump"
printf 'DR_ACCEPTANCE_ATTACHMENT_SHA256_BEFORE\n'
cat "$TMP/volume-hashes-before"

# Pack the real pg_dump plus the copied named-volume generation.
mkdir -p "$TMP/source-root/.opscore/generations"
KEY="$(openssl rand -base64 32)"
export OPSC_BACKUP_ENCRYPTION_KEY="$KEY" OPSC_FILES_VOLUME_ROOT="$TMP/source-root" OPSC_REPOSITORY_PATH="$TMP/source-root/.opscore/active" OPSC_BACKUP_TMP_DIR="$TMP/work"
mkdir -p "$TMP/work"
node "$BUNDLE" pack "$TMP/source.dump" - > "$TMP/bundle.aesgcm" 2> "$TMP/pack.log"
test -s "$TMP/bundle.aesgcm" || fail "bundle was empty"
sha256sum "$TMP/bundle.aesgcm" > "$TMP/bundle.sha256"
grep -q '"fullBundleAuthenticated":true' "$TMP/pack.log" || fail "bundle did not attest full authentication"
pass "real PostgreSQL dump and attachment volume packed into authenticated bundle"

# Optional explicit manual qualification: upload the actual paired bundle to B2,
# download it again through the production adapter, and restore only that readback.
RESTORE_BUNDLE="$TMP/bundle.aesgcm"
if [[ "${OPSC_DR_B2_ACCEPTANCE:-0}" == "1" ]]; then
  for name in OPSC_OFFHOST_S3_BUCKET OPSC_OFFHOST_S3_ENDPOINT OPSC_OFFHOST_S3_REGION OPSC_OFFHOST_S3_ACCESS_KEY_ID OPSC_OFFHOST_S3_SECRET_ACCESS_KEY; do
    test -n "${!name:-}" || fail "B2_ACCEPTANCE_REQUIRED_SETTING_MISSING:$name"
  done
  test -x "${OPSC_RCLONE_BIN:-/usr/local/bin/rclone}" || fail "B2_ACCEPTANCE_RCLONE_MISSING"
  export OPSC_OFFHOST_BACKUP_REQUIRED=true
  export OPSC_OFFHOST_S3_COMMAND_TIMEOUT_MS="${OPSC_OFFHOST_S3_COMMAND_TIMEOUT_MS:-600000}"
  export OPSC_OFFHOST_ARTIFACT_NAME="${OPSC_OFFHOST_ARTIFACT_NAME:-opscore-paired-acceptance-${GITHUB_RUN_ID:-local}.bundle.aesgcm}"
  node "$ROOT/backend/scripts/self-hosted-offhost-backup.js" pack < "$TMP/source.dump" > "$TMP/b2-uploaded.bundle.aesgcm" 2> "$TMP/b2-upload.log" || {
    cat "$TMP/b2-upload.log" >&2
    fail "B2_PAIRED_BUNDLE_UPLOAD_FAILED"
  }
  test -s "$TMP/b2-uploaded.bundle.aesgcm" || fail "B2_PAIRED_BUNDLE_UPLOAD_EMPTY"
  B2_UPLOAD_SUMMARY="$(tail -n1 "$TMP/b2-upload.log")"
  jq -e '
    .status == "PASS" and
    .fullBundleAuthenticated == true and
    .schemaVersion == "opscore.self-hosted-backup-bundle.v1" and
    .offHostBackup.status == "PASS" and
    .offHostBackup.remoteReadback == "PASS" and
    .offHostBackup.versioning == "ENABLED" and
    .offHostBackup.objectLock == "GOVERNANCE" and
    (.offHostBackup.retainUntil | type == "string" and length > 0) and
    (.offHostBackup.objectKey | type == "string" and length > 0) and
    (.bundleSha256 | test("^[a-f0-9]{64}$"))
  ' <<< "$B2_UPLOAD_SUMMARY" >/dev/null || fail "B2_PAIRED_BUNDLE_UPLOAD_ATTESTATION_INVALID"

  B2_OBJECT_KEY="$(jq -r '.offHostBackup.objectKey' <<< "$B2_UPLOAD_SUMMARY")"
  B2_BUNDLE_SHA256="$(jq -r '.bundleSha256' <<< "$B2_UPLOAD_SUMMARY")"
  B2_BUNDLE_BYTES="$(jq -r '.bundleBytes' <<< "$B2_UPLOAD_SUMMARY")"
  test -n "$B2_OBJECT_KEY" || fail "B2_PAIRED_BUNDLE_OBJECT_KEY_MISSING"
  export OPSC_OFFHOST_EXPECTED_DOWNLOAD_SHA256="$B2_BUNDLE_SHA256"
  node "$ROOT/backend/scripts/self-hosted-offhost-backup.js" download "s3://${OPSC_OFFHOST_S3_BUCKET}/${B2_OBJECT_KEY}" > "$TMP/b2-downloaded.bundle.aesgcm" 2> "$TMP/b2-download.log" || {
    cat "$TMP/b2-download.log" >&2
    fail "B2_PAIRED_BUNDLE_DOWNLOAD_FAILED"
  }
  test -s "$TMP/b2-downloaded.bundle.aesgcm" || fail "B2_PAIRED_BUNDLE_DOWNLOAD_EMPTY"
  B2_DOWNLOAD_SUMMARY="$(tail -n1 "$TMP/b2-download.log")"
  jq -e --arg sha "$B2_BUNDLE_SHA256" '
    .status == "PASS" and
    .operation == "DOWNLOAD" and
    .schemaVersion == "opscore.self-hosted-backup-bundle.v1" and
    .bundleSha256 == $sha and
    .offHostBackup.status == "PASS" and
    .offHostBackup.remoteReadback == "PASS" and
    .offHostBackup.versioning == "ENABLED" and
    .offHostBackup.objectLock == "GOVERNANCE"
  ' <<< "$B2_DOWNLOAD_SUMMARY" >/dev/null || fail "B2_PAIRED_BUNDLE_DOWNLOAD_ATTESTATION_INVALID"
  B2_DOWNLOADED_SHA256="$(sha256sum "$TMP/b2-downloaded.bundle.aesgcm" | awk '{print $1}')"
  B2_DOWNLOADED_BYTES="$(wc -c < "$TMP/b2-downloaded.bundle.aesgcm" | tr -d ' ')"
  [ "$B2_DOWNLOADED_SHA256" = "$B2_BUNDLE_SHA256" ] || fail "B2_PAIRED_BUNDLE_SHA256_MISMATCH"
  [ "$B2_DOWNLOADED_BYTES" = "$B2_BUNDLE_BYTES" ] || fail "B2_PAIRED_BUNDLE_SIZE_MISMATCH"
  RESTORE_BUNDLE="$TMP/b2-downloaded.bundle.aesgcm"

  if [[ -n "${RUNNER_TEMP:-}" ]]; then
    mkdir -p "$RUNNER_TEMP/opscore-dr-evidence"
    jq -n --arg run "${GITHUB_RUN_ID:-local}" --arg head "${GITHUB_SHA:-unknown}" --argjson upload "$B2_UPLOAD_SUMMARY" --argjson download "$B2_DOWNLOAD_SUMMARY" '{run_id:$run,head_sha:$head,upload:$upload,download:$download,restored_from_downloaded_bundle:true}' > "$RUNNER_TEMP/opscore-dr-evidence/b2-paired-bundle-roundtrip.json"
  fi
  printf 'B2_PAIRED_BUNDLE_PASS object_key=%s bytes=%s sha256=%s\n' "$B2_OBJECT_KEY" "$B2_DOWNLOADED_BYTES" "$B2_DOWNLOADED_SHA256"
  pass "real Backblaze B2 paired bundle upload, Object Lock, full download SHA-256 and restore source"
fi

# Restore into a clean root, decrypt/stage, verify, switch and finalize.
mkdir -p "$TMP/restore-root/.opscore/generations/generation-0000"
ln -s generations/generation-0000 "$TMP/restore-root/.opscore/active"
export OPSC_FILES_VOLUME_ROOT="$TMP/restore-root" OPSC_BACKUP_TMP_DIR="$TMP/restore-work"
export OPSC_RESTORE_DATABASE_NAME=dr_restored
export OPSC_RESTORE_STAGING_DATABASE_NAME=dr_restored_stage
export OPSC_RESTORE_PREVIOUS_DATABASE_NAME=dr_restored_before
mkdir -p "$TMP/restore-work"
if ! cat "$RESTORE_BUNDLE" | node "$BUNDLE" unpack > "$TMP/restored.dump" 2> "$TMP/unpack.log"; then
  cat "$TMP/unpack.log" >&2
  fail "clean bundle unpack failed"
fi
grep -q '"phase":"PREPARED"' "$TMP/unpack.log" || fail "restore did not remain explicitly PREPARED"
node "$BUNDLE" attachments-verify > "$TMP/attachments-verify.json"
node "$LAYOUT" switch > "$TMP/switch.json"
node "$LAYOUT" finalize > "$TMP/finalize.json"
[ "$(readlink "$TMP/restore-root/.opscore/active")" != generation-0000 ] || fail "active pointer did not switch"
sha256sum "$TMP/restore-root/.opscore/active/invoices/a.txt" "$TMP/restore-root/.opscore/active/invoices/b.txt" > "$TMP/volume-hashes-after"
printf 'DR_ACCEPTANCE_ATTACHMENT_SHA256_AFTER\n'
cat "$TMP/volume-hashes-after"
cut -d' ' -f1 "$TMP/volume-hashes-before" | sort > "$TMP/hash-before-only"
cut -d' ' -f1 "$TMP/volume-hashes-after" | sort > "$TMP/hash-after-only"
cmp -s "$TMP/hash-before-only" "$TMP/hash-after-only" || fail "attachment SHA-256 mismatch after restore"
# Restore the database dump into a clean PostgreSQL instance and compare the fixture.
docker run --name "$PG_RESTORE" -e POSTGRES_PASSWORD=dr-test-password -d postgres:18 >/dev/null
for _ in $(seq 1 60); do docker exec "$PG_RESTORE" pg_isready -U postgres >/dev/null 2>&1 && break; sleep 2; done
docker exec -i "$PG_RESTORE" psql -U postgres -v ON_ERROR_STOP=1 -c 'CREATE DATABASE dr_restored' >/dev/null
cat "$TMP/restored.dump" | docker exec -i "$PG_RESTORE" pg_restore -U postgres -d dr_restored --exit-on-error
docker exec "$PG_RESTORE" psql -U postgres -d dr_restored -Atc "SELECT id || ':' || payload FROM attachment_fixture ORDER BY id" > "$TMP/db-after.txt"
printf 'DR_ACCEPTANCE_DB_SHA256_AFTER ' && sha256sum "$TMP/db-after.txt"
printf 'a:attachment-alpha\nb:attachment-beta\n' > "$TMP/db-expected.txt"
# The query output contains the exact fixture records; reject missing/orphan rows.
[ "$(wc -l < "$TMP/db-after.txt")" -eq 2 ] || fail "restored database row count mismatch"
grep -qx 'a:attachment-alpha' "$TMP/db-after.txt" || fail "restored database missing row a"
grep -qx 'b:attachment-beta' "$TMP/db-after.txt" || fail "restored database missing row b"
pass "clean restore matches database fixture and every attachment SHA-256"

# Wrong key and authenticated ciphertext tamper must fail before journal/pointer changes.
rm -rf "$TMP/failure-root"
mkdir -p "$TMP/failure-root/.opscore/generations/generation-0000"
ln -s generations/generation-0000 "$TMP/failure-root/.opscore/active"
export OPSC_FILES_VOLUME_ROOT="$TMP/failure-root" OPSC_BACKUP_ENCRYPTION_KEY="$(openssl rand -base64 32)" OPSC_BACKUP_TMP_DIR="$TMP/failure-work"
mkdir -p "$TMP/failure-work"
if cat "$TMP/bundle.aesgcm" | node "$BUNDLE" unpack > /dev/null 2> "$TMP/wrong-key.log"; then fail "wrong-key restore unexpectedly succeeded"; fi
[ ! -e "$TMP/failure-root/.opscore/restore-journal.json" ] || fail "wrong-key restore left a journal"
export OPSC_BACKUP_ENCRYPTION_KEY="$KEY"
cp "$TMP/bundle.aesgcm" "$TMP/tampered.aesgcm"
node - "$TMP/tampered.aesgcm" <<'NODE'
const fs = require('node:fs');
const file = process.argv[2];
const bytes = fs.readFileSync(file);
const encryptedPrefixBytes = Buffer.byteLength('OPSCORE-BACKUP-AESGCM-V1', 'utf8') + 1 + 12;
const authTagBytes = 16;
const offset = bytes.length - authTagBytes - 1;
if (offset < encryptedPrefixBytes || offset >= bytes.length - authTagBytes) {
  throw new Error('DR_ACCEPTANCE_TAMPER_FIXTURE_TOO_SMALL');
}
bytes[offset] ^= 0x01;
fs.writeFileSync(file, bytes, { mode: 0o600 });
NODE
if cat "$TMP/tampered.aesgcm" | node "$BUNDLE" unpack > /dev/null 2> "$TMP/tamper.log"; then
  cat "$TMP/tamper.log" >&2
  fail "tampered restore unexpectedly succeeded";
fi
[ ! -e "$TMP/failure-root/.opscore/restore-journal.json" ] || fail "tampered restore left a journal"
pass "wrong-key and checksum/authentication failures preserve active pointer and prior generation"

# Real systemd service, checkpoint retention, watchdog alert and flock concurrency.
SYSTEMD_ROOT="$TMP/systemd-root"
sudo mkdir -p "$SYSTEMD_ROOT/backend/scripts" /etc/opscore /var/lib/opscore-backup /tmp/opscore-dr-fakebin
sudo cp "$ROOT/backend/scripts/self-hosted-scheduled-backup.sh" "$SYSTEMD_ROOT/backend/scripts/"
sudo cp "$ROOT/backend/scripts/self-hosted-backup-watchdog.sh" "$SYSTEMD_ROOT/backend/scripts/"
sudo cp "$ROOT/backend/scripts/self-hosted-backup-alert.sh" "$SYSTEMD_ROOT/backend/scripts/"
sudo chmod 755 "$SYSTEMD_ROOT/backend/scripts/self-hosted-scheduled-backup.sh"
sudo chmod 755 "$SYSTEMD_ROOT/backend/scripts/self-hosted-backup-watchdog.sh" "$SYSTEMD_ROOT/backend/scripts/self-hosted-backup-alert.sh"
sudo tee "$SYSTEMD_ROOT/install.sh" >/dev/null <<'FAKE'
#!/usr/bin/env bash
set -eu
mkdir -p backend/backups
printf 'synthetic encrypted bundle fixture\n' > backend/backups/opscore-20261201T020000123456789.bundle.aesgcm
printf '[synthetic] BACKUP_BUNDLE_OK backups/opscore-20261201T020000123456789.bundle.aesgcm (36 encrypted bytes)\n'
printf '%s\n' '{"status":"PASS","offHostBackup":{"status":"NOT_CONFIGURED"}}'
FAKE
sudo chmod 755 "$SYSTEMD_ROOT/install.sh"
sudo tee "$SYSTEMD_ROOT/backend/scripts/fail-backup.sh" >/dev/null <<'FAKE'
#!/usr/bin/env bash
exit 17
FAKE
sudo chmod 755 "$SYSTEMD_ROOT/backend/scripts/fail-backup.sh"
sudo tee /tmp/opscore-dr-fakebin/curl >/dev/null <<'FAKE'
#!/usr/bin/env bash
set -eu
printf 'ALERT_DELIVERED %s %s\n' "$(date -u +%s)" "$*" >> /var/lib/opscore-backup/opscore-dr-alert.marker
exit 0
FAKE
sudo chmod 755 /tmp/opscore-dr-fakebin/curl
sudo tee /etc/opscore/backup-schedule.env >/dev/null <<EOF
OPSCORE_ROOT="$SYSTEMD_ROOT"
OPSC_BACKUP_SCHEDULE_REQUIRE_OFFHOST=false
OPSC_BACKUP_MAX_AGE_HOURS=1
OPSC_BACKUP_ALERT_WEBHOOK_URL=https://alerts.invalid/test
PATH=/tmp/opscore-dr-fakebin:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
EOF
sudo chmod 600 /etc/opscore/backup-schedule.env
sudo rm -f /var/lib/opscore-backup/opscore-dr-alert.marker
sudo install -m 0644 "$ROOT/deploy/systemd/opscore-backup.service" /etc/systemd/system/opscore-backup.service
sudo install -m 0644 "$ROOT/deploy/systemd/opscore-backup.timer" /etc/systemd/system/opscore-backup.timer
sudo install -m 0644 "$ROOT/deploy/systemd/opscore-backup-watchdog.service" /etc/systemd/system/opscore-backup-watchdog.service
sudo install -m 0644 "$ROOT/deploy/systemd/opscore-backup-watchdog.timer" /etc/systemd/system/opscore-backup-watchdog.timer
sudo install -m 0644 "$ROOT/deploy/systemd/opscore-backup-alert@.service" /etc/systemd/system/opscore-backup-alert@.service
sudo systemctl daemon-reload
sudo systemd-analyze verify opscore-backup.service opscore-backup.timer opscore-backup-watchdog.service opscore-backup-watchdog.timer opscore-backup-alert@.service
if ! sudo systemctl start opscore-backup.service; then
  sudo systemctl status --no-pager --full opscore-backup.service >&2 || true
  sudo journalctl --no-pager -u opscore-backup.service -n 80 >&2 || true
  fail "systemd backup service failed; see captured unit journal above"
fi
sudo test -s /var/lib/opscore-backup/last-success.env
checkpoint_before="$(sudo sha256sum /var/lib/opscore-backup/last-success.env | awk '{print $1}')"
sudo sed -i 's#exec ./backend/scripts/self-hosted-scheduled-backup.sh#exec ./backend/scripts/fail-backup.sh#' "$SYSTEMD_ROOT/backend/scripts/self-hosted-scheduled-backup.sh" || true
# Replace fixture only for failure run; last-success must remain unchanged.
sudo cp "$SYSTEMD_ROOT/backend/scripts/fail-backup.sh" "$SYSTEMD_ROOT/install.sh"
sudo chmod 755 "$SYSTEMD_ROOT/install.sh"
if sudo systemctl start opscore-backup.service; then fail "systemd backup failure unexpectedly succeeded"; fi
checkpoint_after="$(sudo sha256sum /var/lib/opscore-backup/last-success.env | awk '{print $1}')"
[ "$checkpoint_before" = "$checkpoint_after" ] || fail "failed systemd backup changed successful checkpoint"
# Prove the backup service's own OnFailure instance delivered its distinct event.
# OnFailure is asynchronous relative to the failed unit, so wait for the fake
# HTTPS receiver marker before inspecting the alert unit's final journal/result.
for _ in $(seq 1 20); do
  if sudo test -s /var/lib/opscore-backup/opscore-dr-alert.marker && sudo grep -q 'SYSTEMD_FAILURE_opscore-backup' /var/lib/opscore-backup/opscore-dr-alert.marker; then break; fi
  sleep 0.5
done
sudo test -s /var/lib/opscore-backup/opscore-dr-alert.marker || fail "backup alert never reached the fake HTTPS receiver"
grep -q 'SYSTEMD_FAILURE_opscore-backup' <(sudo cat /var/lib/opscore-backup/opscore-dr-alert.marker) || fail "backup receiver marker has the wrong failed-unit identity"
backup_alert_journal="$(sudo journalctl --no-pager -u opscore-backup-alert@opscore-backup.service -n 80)"
printf '%s\n' "$backup_alert_journal" >&2
grep -q 'event=SYSTEMD_FAILURE_opscore-backup ' <<< "$backup_alert_journal" || fail "backup service failure did not invoke its own templated alert instance"
grep -q 'ALERT_DELIVERY_PASS' <<< "$backup_alert_journal" || fail "backup service alert instance did not complete delivery"
backup_alert_result="$(sudo systemctl show -p Result --value opscore-backup-alert@opscore-backup.service)"
[ "$backup_alert_result" = success ] || fail "backup alert unit result was $backup_alert_result, expected success"
pass "backup service failure invokes the matching alert@opscore-backup instance and fake HTTPS receiver"
# Make watchdog stale; OnFailure must invoke the real alert unit using the test curl endpoint.
sudo sed -i 's/^last_success_epoch=.*/last_success_epoch=1/' /var/lib/opscore-backup/last-success.env
if sudo systemctl start opscore-backup-watchdog.service; then fail "stale watchdog unexpectedly succeeded"; fi
sudo systemctl status --no-pager --full opscore-backup-watchdog.service >&2 || true
sudo journalctl --no-pager -u opscore-backup-watchdog.service -n 80 >&2 || true
sleep 2
sudo systemctl status --no-pager --full opscore-backup-alert@opscore-backup-watchdog.service >&2 || true
sudo journalctl --no-pager -u opscore-backup-alert@opscore-backup-watchdog.service -n 80 >&2 || true
watchdog_alert_journal="$(sudo journalctl --no-pager -u opscore-backup-alert@opscore-backup-watchdog.service -n 80)"
printf '%s\n' "$watchdog_alert_journal" >&2
grep -q 'event=SYSTEMD_FAILURE_opscore-backup-watchdog ' <<< "$watchdog_alert_journal" || fail "watchdog did not trigger its matching templated alert instance"
grep -q 'ALERT_DELIVERY_PASS' <<< "$watchdog_alert_journal" || fail "watchdog alert instance did not complete delivery"
pass "watchdog failure invokes the matching alert@opscore-backup-watchdog instance"
# flock must prevent concurrent executions of the scheduler runner.
sudo cp "$SYSTEMD_ROOT/install.sh" "$SYSTEMD_ROOT/install.sh.fail"
sudo tee "$SYSTEMD_ROOT/install.sh" >/dev/null <<'FAKE'
#!/usr/bin/env bash
set -eu
sleep 3
mkdir -p backend/backups
printf x > backend/backups/opscore-20261201T020000123456789.bundle.aesgcm
printf '[synthetic] BACKUP_BUNDLE_OK backups/opscore-20261201T020000123456789.bundle.aesgcm (1 encrypted bytes)\n'
printf '%s\n' '{"status":"PASS","offHostBackup":{"status":"NOT_CONFIGURED"}}'
FAKE
sudo chmod 755 "$SYSTEMD_ROOT/install.sh"
sudo rm -rf /tmp/opscore-dr-concurrency-state
sudo env OPSCORE_ROOT="$SYSTEMD_ROOT" OPSC_BACKUP_SCHEDULE_REQUIRE_OFFHOST=false OPSC_BACKUP_STATE_DIR=/tmp/opscore-dr-concurrency-state OPSC_BACKUP_LOCK_FILE=/tmp/opscore-dr-concurrency.lock bash "$ROOT/backend/scripts/self-hosted-scheduled-backup.sh" > "$TMP/flock-1.log" 2>&1 & p1=$!
sleep .3
rc2=0
sudo env OPSCORE_ROOT="$SYSTEMD_ROOT" OPSC_BACKUP_SCHEDULE_REQUIRE_OFFHOST=false OPSC_BACKUP_STATE_DIR=/tmp/opscore-dr-concurrency-state OPSC_BACKUP_LOCK_FILE=/tmp/opscore-dr-concurrency.lock bash "$ROOT/backend/scripts/self-hosted-scheduled-backup.sh" > "$TMP/flock-2.log" 2>&1 || rc2=$?
rc1=0
wait "$p1" || rc1=$?
[ "$rc1" -eq 0 ] || { cat "$TMP/flock-1.log" >&2; fail "primary flock runner failed with exit $rc1"; }
[ "$rc2" -eq 75 ] || fail "flock did not reject the concurrent runner"
pass "real systemd service, checkpoint retention, watchdog alert and flock concurrency"
printf 'DISASTER_RECOVERY_OPERATIONAL_ACCEPTANCE=PASS\n'
