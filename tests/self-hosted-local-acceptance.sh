#!/usr/bin/env bash
# Disposable, real Docker acceptance test for the self-hosted runtime.
# It copies the checkout to a temp directory and uses an isolated Compose project,
# so it never touches the operator's working tree or existing Compose volumes.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
# Existing PR-triggered Docker acceptance must validate the buyer ZIP, not only
# the source checkout. The dedicated Client Delivery Acceptance workflow already
# starts from an extracted ZIP and sets OPSC_RUN_FROM_CLIENT_ZIP=1.
if [ "${OPSC_RUN_FROM_CLIENT_ZIP:-0}" != "1" ]; then
  ZIP_TMP="$(mktemp -d)"
  cleanup_zip() { rm -rf "$ZIP_TMP"; }
  trap cleanup_zip EXIT
  command -v node >/dev/null 2>&1 || { echo "Node.js is required to build the clean client ZIP" >&2; exit 2; }
  command -v unzip >/dev/null 2>&1 || { echo "unzip is required to test the clean client ZIP" >&2; exit 2; }
  node "$ROOT/scripts/create-client-delivery-zip.js" "$ZIP_TMP/opscore-client-delivery.zip"
  mkdir -p "$ZIP_TMP/extracted"
  unzip -q "$ZIP_TMP/opscore-client-delivery.zip" -d "$ZIP_TMP/extracted"
  test -f "$ZIP_TMP/extracted/mobile/BUILD.md"
  test -f "$ZIP_TMP/extracted/backend/docker-compose.self-hosted.yml"
  if OPSC_RUN_FROM_CLIENT_ZIP=1 OPSC_PREVIOUS_RELEASE_DIR="${OPSC_PREVIOUS_RELEASE_DIR:-}" bash "$ZIP_TMP/extracted/tests/self-hosted-local-acceptance.sh"; then
    exit 0
  else
    status=$?
    exit "$status"
  fi
fi
TMP="$(mktemp -d)"
PROJECT="opscore-local-acceptance-${GITHUB_RUN_ID:-$$}"
export COMPOSE_PROJECT_NAME="$PROJECT"

cleanup() {
  local original_status="$?" cleanup_status=0 residual
  trap - EXIT
  if [ -f "$TMP/backend/.env.self-hosted" ]; then
    (
      cd "$TMP/backend"
      docker compose --env-file .env.self-hosted -f docker-compose.self-hosted.yml down -v --remove-orphans
    ) || cleanup_status=1
  fi
  # Container replacement inside the run (app/db recreate scenarios) can leave
  # compose unable to remove a recreated service in one pass. Remove anything still
  # carrying this run's project label, then assert the project left nothing behind.
  for resource in containers volumes networks; do
    case "$resource" in
      containers) leftover="$(docker ps -aq --filter "label=com.docker.compose.project=$PROJECT")" ;;
      volumes) leftover="$(docker volume ls -q --filter "label=com.docker.compose.project=$PROJECT")" ;;
      networks) leftover="$(docker network ls -q --filter "label=com.docker.compose.project=$PROJECT")" ;;
    esac
    [ -z "$leftover" ] && continue
    case "$resource" in
      containers) docker rm -f $leftover >/dev/null 2>&1 || true ;;
      volumes) docker volume rm $leftover >/dev/null 2>&1 || true ;;
      networks) docker network rm $leftover >/dev/null 2>&1 || true ;;
    esac
  done
  for resource in containers volumes networks; do
    case "$resource" in
      containers) residual="$(docker ps -aq --filter "label=com.docker.compose.project=$PROJECT")" ;;
      volumes) residual="$(docker volume ls -q --filter "label=com.docker.compose.project=$PROJECT")" ;;
      networks) residual="$(docker network ls -q --filter "label=com.docker.compose.project=$PROJECT")" ;;
    esac
    if [ -n "$residual" ]; then
      echo "[acceptance] CLEANUP_FAIL: residual $resource for project $PROJECT: $residual" >&2
      cleanup_status=1
    fi
  done
  rm -rf "$TMP"
  if [ "$cleanup_status" -ne 0 ]; then
    echo "[acceptance] CLEANUP_FAIL: disposable Docker resources were not fully removed" >&2
    exit 1
  fi
  echo "[acceptance] CLEANUP_PASS: disposable containers, volumes, and networks removed"
  exit "$original_status"
}
trap cleanup EXIT

command -v docker >/dev/null 2>&1 || { echo "Docker is required" >&2; exit 2; }
docker compose version >/dev/null 2>&1 || { echo "Docker Compose v2 is required" >&2; exit 2; }

# Test only a disposable copy: installer secrets, certificates, and backup artifacts
# are created under TMP, never in the checked-out repository. When a previous
# client release is supplied, install that release first, then overlay this ZIP
# while preserving local secrets, certificates, backups, and Docker volumes.
UPGRADE_BASELINE_DIR="${OPSC_PREVIOUS_RELEASE_DIR:-}"
if [ -n "$UPGRADE_BASELINE_DIR" ]; then
  [ -d "$UPGRADE_BASELINE_DIR" ] || { echo "[acceptance] previous release directory missing: $UPGRADE_BASELINE_DIR" >&2; exit 2; }
  tar -C "$UPGRADE_BASELINE_DIR" --exclude=.git -cf - . | tar -C "$TMP" -xf -
  mkdir -p "$TMP/docs"
  cp "$ROOT/docs/env.self-hosted.example" "$TMP/docs/env.self-hosted.example"
  # The previous installer referenced a template path that was later corrected;
  # normalize only that path so the baseline release can be installed.
  sed -i 's#../docs/self-hosted/env.self-hosted.example#../docs/env.self-hosted.example#g' "$TMP/install.sh"
  echo "[acceptance] PREVIOUS_RELEASE_BASELINE_READY"
else
  tar -C "$ROOT" --exclude=.git -cf - . | tar -C "$TMP" -xf -
fi

cd "$TMP"
# Preconfigure the disposable test target with the migration runner's explicit
# self-hosted opt-in. Secrets are generated only inside this temporary copy.
cd backend
cp ../docs/env.self-hosted.example .env.self-hosted
set_env() {
  local key="$1" value="$2"
  awk -v key="$key" -v value="$value" 'BEGIN { FS=OFS="=" } $1 == key { $2=value } { print }' .env.self-hosted > .env.self-hosted.tmp
  mv .env.self-hosted.tmp .env.self-hosted
}
set_env POSTGRES_SUPERUSER_PASSWORD "$(openssl rand -hex 24)"
set_env OPSCORE_RUNTIME_PASSWORD "$(openssl rand -hex 24)"
set_env OPSCORE_MIGRATOR_PASSWORD "$(openssl rand -hex 24)"
set_env OPSCORE_WORKER_PASSWORD "$(openssl rand -hex 24)"
set_env OPSC_MIGRATION_ALLOW_SELF_HOSTED 1
set_env OPSC_MIGRATION_CONFIRM_HOST db
set_env OPSC_MIGRATION_CONFIRM_DATABASE opscore
set_env OPSC_TOKEN_FP_KEY "$(openssl rand -hex 32)"
set_env OPSC_TENANT_CONTEXT_HMAC_KEY "$(openssl rand -hex 32)"
set_env OPSC_TENANT_CONTEXT_KEY_ID "ci-self-hosted-acceptance"
# Use isolated high ports: GitHub-hosted runners may already have 80/443 bound.
set_env CADDY_HTTP_PORT 18080
set_env CADDY_HTTPS_PORT 18443
chmod 600 .env.self-hosted
cd "$TMP"

echo "[acceptance] B1-B3 install + health gate"
if ! ./install.sh; then
  echo "[acceptance] installer failed; service diagnostics:" >&2
  (cd backend && docker compose --env-file .env.self-hosted -f docker-compose.self-hosted.yml logs --no-color --tail=200 migrate db app caddy) || true
  exit 1
fi

# Re-run the installer against the existing disposable installation. This proves
# in-place reinstall preserves identity-critical keys and existing database state.
cd "$TMP/backend"
read_env() { sed -n "s/^$1=//p" .env.self-hosted | tail -n 1; }
REINSTALL_DB="$(read_env POSTGRES_DB)"
REINSTALL_DB="${REINSTALL_DB:-opscore}"
REINSTALL_TOKEN_FP_KEY="$(read_env OPSC_TOKEN_FP_KEY)"
REINSTALL_TENANT_KEY="$(read_env OPSC_TENANT_CONTEXT_HMAC_KEY)"
REINSTALL_TENANT_KID="$(read_env OPSC_TENANT_CONTEXT_KEY_ID)"
REINSTALL_BACKUP_KEY="$(read_env OPSC_BACKUP_ENCRYPTION_KEY)"
REINSTALL_RUNTIME_PASSWORD="$(read_env OPSCORE_RUNTIME_PASSWORD)"
docker compose --env-file .env.self-hosted -f docker-compose.self-hosted.yml exec -T db psql -U postgres -d "$REINSTALL_DB" -v ON_ERROR_STOP=1 -c "CREATE TABLE IF NOT EXISTS public.reinstall_acceptance_probe (id integer PRIMARY KEY, marker text NOT NULL); INSERT INTO public.reinstall_acceptance_probe VALUES (1, 'must-survive-reinstall') ON CONFLICT (id) DO UPDATE SET marker=EXCLUDED.marker;" >/dev/null
if [ -n "$UPGRADE_BASELINE_DIR" ]; then
  echo "[acceptance] overlay current client ZIP onto previous release; preserve runtime state"
  tar -C "$ROOT" --exclude=.git --exclude='./backend/.env.self-hosted' --exclude='./backend/.env.app' --exclude='./backend/.secrets' --exclude='./backend/backups' -cf - . | tar -C "$TMP" -xf -
  echo "[acceptance] CLIENT_UPGRADE_OVERLAY_READY"
fi
cd "$TMP"
echo "[acceptance] reinstall/upgrade existing installation without wiping data or rotating secrets"
if ! ./install.sh; then
  echo "[acceptance] reinstall failed; service diagnostics:" >&2
  (cd backend && docker compose --env-file .env.self-hosted -f docker-compose.self-hosted.yml logs --no-color --tail=200 migrate db app caddy) || true
  exit 1
fi
cd "$TMP/backend"
[ "$(read_env OPSC_TOKEN_FP_KEY)" = "$REINSTALL_TOKEN_FP_KEY" ] || { echo "reinstall rotated token fingerprint key" >&2; exit 1; }
[ "$(read_env OPSC_TENANT_CONTEXT_HMAC_KEY)" = "$REINSTALL_TENANT_KEY" ] || { echo "reinstall rotated tenant-context signing key" >&2; exit 1; }
[ "$(read_env OPSC_TENANT_CONTEXT_KEY_ID)" = "$REINSTALL_TENANT_KID" ] || { echo "reinstall changed tenant-context key ID" >&2; exit 1; }
[ "$(read_env OPSC_BACKUP_ENCRYPTION_KEY)" = "$REINSTALL_BACKUP_KEY" ] || { echo "reinstall rotated backup encryption key" >&2; exit 1; }
[ "$(read_env OPSCORE_RUNTIME_PASSWORD)" = "$REINSTALL_RUNTIME_PASSWORD" ] || { echo "reinstall rotated runtime database password" >&2; exit 1; }
REINSTALL_MARKER="$(docker compose --env-file .env.self-hosted -f docker-compose.self-hosted.yml exec -T db psql -U postgres -d "$REINSTALL_DB" -Atqc "SELECT marker FROM public.reinstall_acceptance_probe WHERE id=1;")"
[ "$REINSTALL_MARKER" = "must-survive-reinstall" ] || { echo "reinstall lost existing database state: $REINSTALL_MARKER" >&2; exit 1; }
echo "[acceptance] REINSTALL_PRESERVATION_PASS: database sentinel and identity-critical secrets preserved"

cd "$TMP/backend"
COMPOSE=(docker compose --env-file .env.self-hosted -f docker-compose.self-hosted.yml)
# This is a disposable acceptance project, never a Production deployment. Open
# only its isolated app traffic gate so the post-restore authenticated business
# transaction can be exercised; the repository/operator template remains held.
set_env OPSC_PRODUCTION_HOLD false
"${COMPOSE[@]}" up -d --no-deps --force-recreate app
for attempt in $(seq 1 30); do
  if "${COMPOSE[@]}" exec -T app node -e "require('node:http').get('http://127.0.0.1:3000/api/health',r=>process.exit(r.statusCode===200?0:1)).on('error',()=>process.exit(1))" >/dev/null 2>&1; then
    echo "[acceptance] disposable app restarted with traffic gate open for authenticated restore verification"
    break
  fi
  if [ "$attempt" -eq 30 ]; then
    echo "[acceptance] disposable app did not become healthy after the isolated hold override" >&2
    "${COMPOSE[@]}" logs --no-color --tail=120 app >&2 || true
    exit 1
  fi
  sleep 2
done
DB="$(sed -n 's/^POSTGRES_DB=//p' .env.self-hosted | tail -n 1)"
DB="${DB:-opscore}"

# Migration 128 is a shared system-level login throttle (not tenant business data).
# Verify the real PostgreSQL catalog, migration ledger, FORCE RLS and runtime grants
# on the disposable PostgreSQL 18 installation before proceeding with restore drills.
echo "[acceptance] verify migration 128 login_throttle on real PostgreSQL"
EXPECTED_M128_SHA="$(sha256sum sql/postgres/128_auth_login_throttle_repair.sql | awk '{print $1}')"
M128_LEDGER=$("${COMPOSE[@]}" exec -T db psql -U postgres -d "$DB" -Atqc "SELECT sha256 FROM public.schema_migrations WHERE filename='128_auth_login_throttle_repair.sql';")
[ "$M128_LEDGER" = "$EXPECTED_M128_SHA" ] || { echo "migration 128 ledger digest does not match exact source: $M128_LEDGER" >&2; exit 1; }
M128_RLS=$("${COMPOSE[@]}" exec -T db psql -U postgres -d "$DB" -Atqc "SELECT CASE WHEN relrowsecurity AND relforcerowsecurity THEN '1:1' ELSE '0:0' END FROM pg_class WHERE oid='public.login_throttle'::regclass;")
[ "$M128_RLS" = "1:1" ] || { echo "migration 128 login_throttle RLS/FORCE RLS invalid: $M128_RLS" >&2; exit 1; }
M128_POLICY=$("${COMPOSE[@]}" exec -T db psql -U postgres -d "$DB" -Atqc "SELECT count(*) FROM pg_policies WHERE schemaname='public' AND tablename='login_throttle' AND policyname='opscore_system_table_guard' AND cmd='ALL' AND roles @> ARRAY['opscore_runtime']::name[] AND coalesce(qual,'') IN ('true','(true)') AND coalesce(with_check,'') IN ('true','(true)');")
[ "$M128_POLICY" = "1" ] || { echo "migration 128 runtime system-table policy missing or invalid: $M128_POLICY" >&2; exit 1; }
M128_GRANTS=$("${COMPOSE[@]}" exec -T db psql -U postgres -d "$DB" -Atqc "SELECT (has_table_privilege('opscore_runtime','public.login_throttle','SELECT') AND has_table_privilege('opscore_runtime','public.login_throttle','INSERT') AND has_table_privilege('opscore_runtime','public.login_throttle','UPDATE') AND has_table_privilege('opscore_runtime','public.login_throttle','DELETE'))::int;")
[ "$M128_GRANTS" = "1" ] || { echo "migration 128 runtime CRUD grants missing: $M128_GRANTS" >&2; exit 1; }
M128_RUNTIME_READ=$("${COMPOSE[@]}" exec -T db psql -U postgres -d "$DB" -Atqc "SET ROLE opscore_runtime; SELECT count(*) >= 0 FROM public.login_throttle; RESET ROLE;" | tail -n 1)
[ "$M128_RUNTIME_READ" = "t" ] || { echo "migration 128 runtime role cannot read its RLS-guarded system table: $M128_RUNTIME_READ" >&2; exit 1; }
echo "[acceptance] MIGRATION_128_POSTGRES18_RLS_GRANTS_PASS"

echo "[acceptance] create pre-backup sentinel"
"${COMPOSE[@]}" exec -T db psql -U postgres -d "$DB" -v ON_ERROR_STOP=1 -c \
  "CREATE TABLE public.local_acceptance_probe (id integer PRIMARY KEY, marker text NOT NULL); INSERT INTO public.local_acceptance_probe VALUES (1, 'before-backup');" >/dev/null

echo "[acceptance] seed one real attachment so the paired bundle carries its file component"
# Paired-bundle policy refuses a database-only artifact at pack time
# (ATTACHMENT_ARCHIVE_MISSING). A fresh install legitimately has an empty
# attachment generation, so the fixture must create the first attachment
# BEFORE the first backup, not after it.
"${COMPOSE[@]}" exec -T app sh -c 'mkdir -p /var/lib/opscore/files && printf "sentinel-before-recreate" > /var/lib/opscore/files/.opscore/active/local-acceptance-attachment.txt'

echo "[acceptance] create and verify backup"
./../install.sh --backup
BACKUP="$(find backups -maxdepth 1 -type f -name 'opscore-[0-9]*.bundle.aesgcm' -print | sort | tail -n 1)"
[ -n "$BACKUP" ] && [ -s "$BACKUP" ] || { echo "backup artifact missing/empty" >&2; exit 1; }

echo "[acceptance] mutate DB after backup"
"${COMPOSE[@]}" exec -T db psql -U postgres -d "$DB" -v ON_ERROR_STOP=1 -c \
  "INSERT INTO public.local_acceptance_probe VALUES (2, 'after-backup');" >/dev/null

echo "[acceptance] restore verified archive and run post-restore health gate"
if ! ./../install.sh --restore "$BACKUP" --yes; then
  echo "[acceptance] restore failed; migration and service diagnostics:" >&2
  "${COMPOSE[@]}" logs --no-color --tail=300 migrate app db >&2 || true
  exit 1
fi

COUNT="$("${COMPOSE[@]}" exec -T db psql -U postgres -d "$DB" -Atqc \
  "SELECT count(*) FROM public.local_acceptance_probe WHERE id=1 AND marker='before-backup';")"
[ "$COUNT" = "1" ] || { echo "restore did not recover the backup sentinel (count=$COUNT)" >&2; exit 1; }
EXTRA="$("${COMPOSE[@]}" exec -T db psql -U postgres -d "$DB" -Atqc \
  "SELECT count(*) FROM public.local_acceptance_probe WHERE id=2;")"
[ "$EXTRA" = "0" ] || { echo "restore unexpectedly retained post-backup mutation (count=$EXTRA)" >&2; exit 1; }

ROLLBACK_COUNT="$("${COMPOSE[@]}" exec -T db psql -U postgres -d postgres -Atqc \
  "SELECT count(*) FROM pg_database WHERE datname LIKE '${DB:0:20}_before_%';")"
[ "$ROLLBACK_COUNT" -ge 1 ] || { echo "restore did not retain the pre-restore database" >&2; exit 1; }

# --- Attachment durability: the file root must survive container recreation ---
# The app container is disposable; a filesystem write inside the container layer is
# lost on replace, so this proves the named volume plus the file component of the
# backup actually protect stored attachments.
echo "[acceptance] attachment volume: write sentinel outside the container layer"
COMPOSE=(docker compose --env-file .env.self-hosted -f docker-compose.self-hosted.yml)
"${COMPOSE[@]}" exec -T app sh -c 'mkdir -p /var/lib/opscore/files && printf "sentinel-before-recreate" > /var/lib/opscore/files/.opscore/active/local-acceptance-attachment.txt'

echo "[acceptance] attachment volume: recreate the app container"
"${COMPOSE[@]}" up -d --force-recreate --no-deps app >/dev/null
# The recreated container needs a moment before it serves traffic; poll the
# in-container health endpoint instead of assuming the first probe wins.
recreated_healthy=0
for _attempt in $(seq 1 60); do
  if "${COMPOSE[@]}" exec -T app node -e "require('node:http').get('http://127.0.0.1:3000/api/health',r=>process.exit(r.statusCode===200?0:1)).on('error',()=>process.exit(1))" >/dev/null 2>&1; then
    recreated_healthy=1; break
  fi
  sleep 2
done
[ "$recreated_healthy" = "1" ] || { echo "recreated app container never became healthy" >&2; exit 1; }
SURVIVOR="$("${COMPOSE[@]}" exec -T app sh -c 'cat /var/lib/opscore/files/.opscore/active/local-acceptance-attachment.txt' | tr -d '\r')"
[ "$SURVIVOR" = "sentinel-before-recreate" ] || { echo "attachment did not survive app container recreation (got: $SURVIVOR)" >&2; exit 1; }

echo "[acceptance] attachment volume: file component is included in backup and restored"
./../install.sh --backup
FILES_BUNDLE="$(find backups -maxdepth 1 -type f -name 'opscore-[0-9]*.bundle.aesgcm' -print | sort | tail -n 1)"
[ -n "$FILES_BUNDLE" ] && [ -s "$FILES_BUNDLE" ] || { echo "attachment-inclusive encrypted bundle missing/empty" >&2; exit 1; }
./../install.sh --restore "$FILES_BUNDLE" --yes
RESTORED="$("${COMPOSE[@]}" exec -T app sh -c 'cat /var/lib/opscore/files/.opscore/active/local-acceptance-attachment.txt' | tr -d '\r')"
[ "$RESTORED" = "sentinel-before-recreate" ] || { echo "attachment was not restored from the backup file component (got: $RESTORED)" >&2; exit 1; }


# --- Interrupted compensation recovery: crash after candidate DB is moved back to staging ---
# Start with live-only markers that do not exist in FILES_BUNDLE. The recovery path
# must restore this pre-restore DB and attachment generation, not the bundle candidate.
echo "[acceptance] recovery fault injection: add live-only DB and attachment markers"
"${COMPOSE[@]}" exec -T db psql -U postgres -d "$DB" -v ON_ERROR_STOP=1 -c \
  "INSERT INTO public.local_acceptance_probe VALUES (3, 'live-before-recovery');" >/dev/null
"${COMPOSE[@]}" exec -T app sh -c 'printf "live-before-recovery" > /var/lib/opscore/files/.opscore/active/recovery-live-attachment.txt'
RECOVERY_STAMP="$(date -u +%s)"
RECOVERY_STAGE="${DB:0:20}_fault_stage_${RECOVERY_STAMP}"
RECOVERY_BACKUP="${DB:0:20}_fault_before_${RECOVERY_STAMP}"
"${COMPOSE[@]}" stop app webhook-worker >/dev/null
"${COMPOSE[@]}" exec -T db createdb -U postgres --template=template0 --owner=neondb_owner "$RECOVERY_STAGE"
if ! cat "$FILES_BUNDLE" |
     "${COMPOSE[@]}" run --rm --no-deps -T \
       -e "OPSC_RESTORE_DATABASE_NAME=$DB" \
       -e "OPSC_RESTORE_STAGING_DATABASE_NAME=$RECOVERY_STAGE" \
       -e "OPSC_RESTORE_PREVIOUS_DATABASE_NAME=$RECOVERY_BACKUP" \
       -e "OPSC_RESTORE_PREVIOUS_APP_RUNNING=1" \
       -e "OPSC_RESTORE_PREVIOUS_WEBHOOK_WORKER_RUNNING=0" \
       backup-tools node scripts/self-hosted-backup-bundle.js unpack |
     "${COMPOSE[@]}" exec -T db pg_restore -U postgres -d "$RECOVERY_STAGE"; then
  echo "fault-injection bundle could not be staged" >&2
  exit 1
fi
STAGE_LIVE_MARKER="$("${COMPOSE[@]}" exec -T db psql -U postgres -d "$RECOVERY_STAGE" -Atqc \
  "SELECT count(*) FROM public.local_acceptance_probe WHERE id=3;")"
[ "$STAGE_LIVE_MARKER" = "0" ] || { echo "fault-injection stage unexpectedly contains post-backup DB marker" >&2; exit 1; }
"${COMPOSE[@]}" exec -T db psql -U postgres -d postgres -v ON_ERROR_STOP=1 -c \
  "ALTER DATABASE \"$DB\" RENAME TO \"$RECOVERY_BACKUP\";" >/dev/null
"${COMPOSE[@]}" exec -T db psql -U postgres -d postgres -v ON_ERROR_STOP=1 -c \
  "ALTER DATABASE \"$RECOVERY_STAGE\" RENAME TO \"$DB\";" >/dev/null
"${COMPOSE[@]}" run --rm --no-deps -T backup-tools node scripts/self-hosted-storage-layout.js switch >/dev/null
"${COMPOSE[@]}" run --rm --no-deps -T backup-tools node scripts/self-hosted-storage-layout.js mark-rollback >/dev/null
# Simulate process death after the candidate was renamed back to staging, but
# before the previous DB was renamed from RECOVERY_BACKUP to the live DB name.
"${COMPOSE[@]}" exec -T db psql -U postgres -d postgres -v ON_ERROR_STOP=1 -c \
  "ALTER DATABASE \"$DB\" RENAME TO \"$RECOVERY_STAGE\";" >/dev/null
if "${COMPOSE[@]}" run --rm --no-deps -T backup-tools node scripts/self-hosted-storage-layout.js assert-ready >/dev/null 2>&1; then
  echo "application storage gate accepted a ROLLING_BACK journal" >&2
  exit 1
fi
echo "[acceptance] recovery fault injection: resume ROLLING_BACK from database catalog state"
./../install.sh --recover-restore
RECOVERED_LIVE_MARKER="$("${COMPOSE[@]}" exec -T db psql -U postgres -d "$DB" -Atqc \
  "SELECT count(*) FROM public.local_acceptance_probe WHERE id=3 AND marker='live-before-recovery';")"
[ "$RECOVERED_LIVE_MARKER" = "1" ] || { echo "recovery did not restore pre-restore database after injected interruption" >&2; exit 1; }
RECOVERED_ATTACHMENT="$("${COMPOSE[@]}" exec -T app sh -c 'cat /var/lib/opscore/files/.opscore/active/recovery-live-attachment.txt' | tr -d '\r')"
[ "$RECOVERED_ATTACHMENT" = "live-before-recovery" ] || { echo "recovery did not restore pre-restore attachment generation" >&2; exit 1; }
RECOVERY_JOURNAL="$("${COMPOSE[@]}" run --rm --no-deps -T backup-tools node scripts/self-hosted-storage-layout.js recover-info)"
[ "$RECOVERY_JOURNAL" = "NO_RESTORE_PENDING" ] || { echo "recovery journal was not durably finalized" >&2; exit 1; }
RECOVERY_DB_RESIDUE="$("${COMPOSE[@]}" exec -T db psql -U postgres -d postgres -Atqc \
  "SELECT count(*) FROM pg_database WHERE datname IN ('$RECOVERY_STAGE','$RECOVERY_BACKUP');")"
[ "$RECOVERY_DB_RESIDUE" = "0" ] || { echo "recovery left staging/backup DB residue ($RECOVERY_DB_RESIDUE)" >&2; exit 1; }

# Second retry boundary: the old DB is already live again, while its journal and
# candidate staging DB still exist. Recovery must recognize this as an idempotent
# post-DB-rollback state and finish the attachment-pointer rollback.
echo "[acceptance] recovery fault injection: retry after previous DB rename completed"
"${COMPOSE[@]}" exec -T db psql -U postgres -d "$DB" -v ON_ERROR_STOP=1 -c \
  "INSERT INTO public.local_acceptance_probe VALUES (4, 'live-before-second-recovery');" >/dev/null
"${COMPOSE[@]}" exec -T app sh -c 'printf "live-before-second-recovery" > /var/lib/opscore/files/.opscore/active/recovery-second-attachment.txt'
RECOVERY_STAMP_2="$(date -u +%s)"
RECOVERY_STAGE_2="${DB:0:20}_fault2_stage_${RECOVERY_STAMP_2}"
RECOVERY_BACKUP_2="${DB:0:20}_fault2_before_${RECOVERY_STAMP_2}"
"${COMPOSE[@]}" stop app webhook-worker >/dev/null
"${COMPOSE[@]}" exec -T db createdb -U postgres --template=template0 --owner=neondb_owner "$RECOVERY_STAGE_2"
if ! cat "$FILES_BUNDLE" |
     "${COMPOSE[@]}" run --rm --no-deps -T \
       -e "OPSC_RESTORE_DATABASE_NAME=$DB" \
       -e "OPSC_RESTORE_STAGING_DATABASE_NAME=$RECOVERY_STAGE_2" \
       -e "OPSC_RESTORE_PREVIOUS_DATABASE_NAME=$RECOVERY_BACKUP_2" \
       -e "OPSC_RESTORE_PREVIOUS_APP_RUNNING=1" \
       -e "OPSC_RESTORE_PREVIOUS_WEBHOOK_WORKER_RUNNING=0" \
       backup-tools node scripts/self-hosted-backup-bundle.js unpack |
     "${COMPOSE[@]}" exec -T db pg_restore -U postgres -d "$RECOVERY_STAGE_2"; then
  echo "second fault-injection bundle could not be staged" >&2
  exit 1
fi
"${COMPOSE[@]}" exec -T db psql -U postgres -d postgres -v ON_ERROR_STOP=1 -c \
  "ALTER DATABASE \"$DB\" RENAME TO \"$RECOVERY_BACKUP_2\";" >/dev/null
"${COMPOSE[@]}" exec -T db psql -U postgres -d postgres -v ON_ERROR_STOP=1 -c \
  "ALTER DATABASE \"$RECOVERY_STAGE_2\" RENAME TO \"$DB\";" >/dev/null
"${COMPOSE[@]}" run --rm --no-deps -T backup-tools node scripts/self-hosted-storage-layout.js switch >/dev/null
"${COMPOSE[@]}" run --rm --no-deps -T backup-tools node scripts/self-hosted-storage-layout.js mark-rollback >/dev/null
# Replay the first two compensating database renames, then simulate process death
# before deleting the stage DB and restoring the previous attachment generation.
"${COMPOSE[@]}" exec -T db psql -U postgres -d postgres -v ON_ERROR_STOP=1 -c \
  "ALTER DATABASE \"$DB\" RENAME TO \"$RECOVERY_STAGE_2\";" >/dev/null
"${COMPOSE[@]}" exec -T db psql -U postgres -d postgres -v ON_ERROR_STOP=1 -c \
  "ALTER DATABASE \"$RECOVERY_BACKUP_2\" RENAME TO \"$DB\";" >/dev/null
if "${COMPOSE[@]}" run --rm --no-deps -T backup-tools node scripts/self-hosted-storage-layout.js assert-ready >/dev/null 2>&1; then
  echo "application storage gate accepted the post-DB-rollback ROLLING_BACK journal" >&2
  exit 1
fi
./../install.sh --recover-restore
RECOVERED_SECOND_MARKER="$("${COMPOSE[@]}" exec -T db psql -U postgres -d "$DB" -Atqc \
  "SELECT count(*) FROM public.local_acceptance_probe WHERE id=4 AND marker='live-before-second-recovery';")"
[ "$RECOVERED_SECOND_MARKER" = "1" ] || { echo "retry lost pre-restore DB after the old DB was already restored" >&2; exit 1; }
RECOVERED_SECOND_ATTACHMENT="$("${COMPOSE[@]}" exec -T app sh -c 'cat /var/lib/opscore/files/.opscore/active/recovery-second-attachment.txt' | tr -d '\r')"
[ "$RECOVERED_SECOND_ATTACHMENT" = "live-before-second-recovery" ] || { echo "retry did not restore the previous attachment generation at the second boundary" >&2; exit 1; }
RECOVERY_JOURNAL_2="$("${COMPOSE[@]}" run --rm --no-deps -T backup-tools node scripts/self-hosted-storage-layout.js recover-info)"
[ "$RECOVERY_JOURNAL_2" = "NO_RESTORE_PENDING" ] || { echo "second recovery journal remains pending" >&2; exit 1; }
RECOVERY_DB_RESIDUE_2="$("${COMPOSE[@]}" exec -T db psql -U postgres -d postgres -Atqc \
  "SELECT count(*) FROM pg_database WHERE datname IN ('$RECOVERY_STAGE_2','$RECOVERY_BACKUP_2');")"
[ "$RECOVERY_DB_RESIDUE_2" = "0" ] || { echo "second recovery left staging/backup DB residue ($RECOVERY_DB_RESIDUE_2)" >&2; exit 1; }


# Third retry boundary: the candidate DB is live and previous DB is under its
# backup name, but no rollback DDL has run yet. Exercise the helper's first
# compensating rename (candidate -> staging) and the following previous DB rename.
echo "[acceptance] recovery fault injection: rollback before the first compensating DB rename"
"${COMPOSE[@]}" exec -T db psql -U postgres -d "$DB" -v ON_ERROR_STOP=1 -c \
  "INSERT INTO public.local_acceptance_probe VALUES (5, 'live-before-third-recovery');" >/dev/null
"${COMPOSE[@]}" exec -T app sh -c 'printf "live-before-third-recovery" > /var/lib/opscore/files/.opscore/active/recovery-third-attachment.txt'
RECOVERY_STAMP_3="$(date -u +%s)"
RECOVERY_STAGE_3="${DB:0:20}_fault3_stage_${RECOVERY_STAMP_3}"
RECOVERY_BACKUP_3="${DB:0:20}_fault3_before_${RECOVERY_STAMP_3}"
"${COMPOSE[@]}" stop app webhook-worker >/dev/null
"${COMPOSE[@]}" exec -T db createdb -U postgres --template=template0 --owner=neondb_owner "$RECOVERY_STAGE_3"
if ! cat "$FILES_BUNDLE" |
     "${COMPOSE[@]}" run --rm --no-deps -T \
       -e "OPSC_RESTORE_DATABASE_NAME=$DB" \
       -e "OPSC_RESTORE_STAGING_DATABASE_NAME=$RECOVERY_STAGE_3" \
       -e "OPSC_RESTORE_PREVIOUS_DATABASE_NAME=$RECOVERY_BACKUP_3" \
       -e "OPSC_RESTORE_PREVIOUS_APP_RUNNING=1" \
       -e "OPSC_RESTORE_PREVIOUS_WEBHOOK_WORKER_RUNNING=0" \
       backup-tools node scripts/self-hosted-backup-bundle.js unpack |
     "${COMPOSE[@]}" exec -T db pg_restore -U postgres -d "$RECOVERY_STAGE_3"; then
  echo "third fault-injection bundle could not be staged" >&2
  exit 1
fi
"${COMPOSE[@]}" exec -T db psql -U postgres -d postgres -v ON_ERROR_STOP=1 -c \
  "ALTER DATABASE \"$DB\" RENAME TO \"$RECOVERY_BACKUP_3\";" >/dev/null
"${COMPOSE[@]}" exec -T db psql -U postgres -d postgres -v ON_ERROR_STOP=1 -c \
  "ALTER DATABASE \"$RECOVERY_STAGE_3\" RENAME TO \"$DB\";" >/dev/null
"${COMPOSE[@]}" run --rm --no-deps -T backup-tools node scripts/self-hosted-storage-layout.js switch >/dev/null
"${COMPOSE[@]}" run --rm --no-deps -T backup-tools node scripts/self-hosted-storage-layout.js mark-rollback >/dev/null
# Simulate interruption immediately after the durable rollback intent, before any
# compensation. The recoverer must move the candidate aside, restore the old DB,
# remove the staging candidate, and switch attachments back as one safe sequence.
if "${COMPOSE[@]}" run --rm --no-deps -T backup-tools node scripts/self-hosted-storage-layout.js assert-ready >/dev/null 2>&1; then
  echo "application storage gate accepted ROLLING_BACK before compensation" >&2
  exit 1
fi
./../install.sh --recover-restore
RECOVERED_THIRD_MARKER="$("${COMPOSE[@]}" exec -T db psql -U postgres -d "$DB" -Atqc \
  "SELECT count(*) FROM public.local_acceptance_probe WHERE id=5 AND marker='live-before-third-recovery';")"
[ "$RECOVERED_THIRD_MARKER" = "1" ] || { echo "first rollback compensation lost pre-restore DB" >&2; exit 1; }
RECOVERED_THIRD_ATTACHMENT="$("${COMPOSE[@]}" exec -T app sh -c 'cat /var/lib/opscore/files/.opscore/active/recovery-third-attachment.txt' | tr -d '\r')"
[ "$RECOVERED_THIRD_ATTACHMENT" = "live-before-third-recovery" ] || { echo "first rollback compensation did not restore previous attachments" >&2; exit 1; }
RECOVERY_JOURNAL_3="$("${COMPOSE[@]}" run --rm --no-deps -T backup-tools node scripts/self-hosted-storage-layout.js recover-info)"
[ "$RECOVERY_JOURNAL_3" = "NO_RESTORE_PENDING" ] || { echo "third recovery journal remains pending" >&2; exit 1; }
RECOVERY_DB_RESIDUE_3="$("${COMPOSE[@]}" exec -T db psql -U postgres -d postgres -Atqc \
  "SELECT count(*) FROM pg_database WHERE datname IN ('$RECOVERY_STAGE_3','$RECOVERY_BACKUP_3');")"
[ "$RECOVERY_DB_RESIDUE_3" = "0" ] || { echo "third recovery left staging/backup DB residue ($RECOVERY_DB_RESIDUE_3)" >&2; exit 1; }


# --- Item 86: recreate the database container without losing data ---
# The DB volume is the durable unit; replacing the container must keep the schema
# and the rows, and the application must come back healthy against the same data.
echo "[acceptance] db container recreate: record a marker before replacement"
"${COMPOSE[@]}" exec -T db psql -U postgres -d "$DB" -v ON_ERROR_STOP=1 -c \
  "INSERT INTO public.local_acceptance_probe VALUES (6, 'survives-db-recreate');" >/dev/null
DB_CID="$("${COMPOSE[@]}" ps -q db)"
[ -n "$DB_CID" ] || { echo "database container is not running before the recreate test" >&2; exit 1; }
DB_MOUNT="$(docker inspect -f '{{range .Mounts}}{{.Name}}{{end}}' "$DB_CID")"
[ -n "$DB_MOUNT" ] || { echo "database container has no named volume; data could not survive replacement" >&2; exit 1; }
"${COMPOSE[@]}" up -d --force-recreate --no-deps db >/dev/null
db_ready=0
for _ in $(seq 1 60); do
  if "${COMPOSE[@]}" exec -T db pg_isready -U postgres >/dev/null 2>&1; then db_ready=1; break; fi
  sleep 2
done
[ "$db_ready" = "1" ] || { echo "recreated database container never became ready" >&2; exit 1; }
DB_RECREATE_MARKER="$("${COMPOSE[@]}" exec -T db psql -U postgres -d "$DB" -Atqc \
  "SELECT count(*) FROM public.local_acceptance_probe WHERE id=6 AND marker='survives-db-recreate';")"
[ "$DB_RECREATE_MARKER" = "1" ] || { echo "database data did not survive db container recreation (got: $DB_RECREATE_MARKER)" >&2; exit 1; }
"${COMPOSE[@]}" up -d --no-deps app webhook-worker >/dev/null
app_ready=0
for _ in $(seq 1 60); do
  if "${COMPOSE[@]}" exec -T app node -e "require('node:http').get('http://127.0.0.1:3000/api/health',r=>process.exit(r.statusCode===200?0:1)).on('error',()=>process.exit(1))" >/dev/null 2>&1; then app_ready=1; break; fi
  sleep 2
done
[ "$app_ready" = "1" ] || { echo "application did not return to health after db container recreation" >&2; exit 1; }
echo "[acceptance] db container recreate: data ($DB_MOUNT) and application health preserved"

# --- Item 84 proxy: every long-lived service must declare a restart policy ---
# A hosted runner cannot reboot a kernel, so the declared policies are verified here
# and the daemon restart below exercises the recovery path they control. Both are a
# proxy for host reboot, not a substitute: the real proof needs a rebootable machine.
echo "[acceptance] restart policy declaration"
for svc in app db caddy; do
  cid="$("${COMPOSE[@]}" ps -q "$svc")"
  [ -n "$cid" ] || { echo "service $svc has no running container" >&2; exit 1; }
  policy="$(docker inspect -f '{{.HostConfig.RestartPolicy.Name}}' "$cid")"
  case "$policy" in
    always|unless-stopped|on-failure) echo "  $svc restart=$policy (survives daemon restart)" ;;
    *) echo "service $svc has restart policy '$policy', which will not survive a host reboot" >&2; exit 1 ;;
  esac
done

if [ "${OPSC_ACCEPTANCE_DAEMON_RESTART:-0}" = "1" ]; then
  echo "[acceptance] daemon restart proxy: restarting Docker and expecting the declared policies to recover the stack"
  sudo systemctl restart docker || { echo "docker daemon restart failed" >&2; exit 1; }
  for _ in $(seq 1 60); do
    if docker info >/dev/null 2>&1; then break; fi
    sleep 2
  done
  "${COMPOSE[@]}" up -d >/dev/null
  daemon_ready=0
  for _ in $(seq 1 90); do
    if "${COMPOSE[@]}" exec -T app node -e "require('node:http').get('http://127.0.0.1:3000/api/health',r=>process.exit(r.statusCode===200?0:1)).on('error',()=>process.exit(1))" >/dev/null 2>&1; then daemon_ready=1; break; fi
    sleep 2
  done
  [ "$daemon_ready" = "1" ] || { echo "stack did not recover after docker daemon restart" >&2; exit 1; }
  DAEMON_MARKER="$("${COMPOSE[@]}" exec -T db psql -U postgres -d "$DB" -Atqc \
    "SELECT count(*) FROM public.local_acceptance_probe WHERE id=6;")"
  [ "$DAEMON_MARKER" = "1" ] || { echo "data was lost across the daemon restart" >&2; exit 1; }
  echo "[acceptance] daemon restart proxy: stack healthy again with data intact"
fi


# --- Item 89: isolated disk-full, DNS-failure and DB-down fault matrix ---
# All fault injection is confined to this disposable Compose project and a
# throwaway container. No host filesystem, customer service, or production DB
# is touched. Each failure must be bounded and the stack must recover intact.
echo "[acceptance] item 89: isolated ENOSPC fault injection"
FAULT_IMAGE="$(docker compose images -q app | head -n 1)"
[ -n "$FAULT_IMAGE" ] || { echo "fault test app image is unavailable" >&2; exit 1; }
docker run --rm --network none --tmpfs /fault:size=1m "$FAULT_IMAGE" node -e "
const fs=require('node:fs');
try {
  fs.writeFileSync('/fault/fill', Buffer.alloc(4*1024*1024, 0x5a));
  console.error('ENOSPC injection unexpectedly wrote beyond the 1 MiB tmpfs limit');
  process.exit(1);
} catch (error) {
  if (error.code !== 'ENOSPC') {
    console.error('fault probe failed for a reason other than ENOSPC:', error.code || error.message);
    process.exit(2);
  }
  console.log('ENOSPC=' + error.code);
}
"
echo "[acceptance] ENOSPC observed in disposable 1 MiB tmpfs"

echo "[acceptance] item 89: isolated DNS failure"
"${COMPOSE[@]}" exec -T app node -e "
const dns=require('node:dns').promises;
dns.lookup('opscore-intentionally-absent.invalid').then(
  ()=>{console.error('unexpected DNS resolution');process.exit(1)},
  e=>{if(e.code!=='ENOTFOUND' && e.code!=='EAI_AGAIN'){console.error(e.code);process.exit(2)};console.log('DNS_FAILURE='+e.code)}
)
"

echo "[acceptance] item 89: database-down failure detection and recovery"
# Resolve the service address while Compose DNS is still available. Stopping a
# Compose service can remove its DNS alias; probing the captured container IP
# avoids mistaking that expected DNS removal for a database outage.
DB_PROBE_IP="$("${COMPOSE[@]}" exec -T app node -e "
  require('node:dns').lookup('db',{family:4},(error,address)=>{
    if(error){console.error(error.code||error.message);process.exit(1)}
    console.log(address)
  })
" | tr -d '\r')"
[[ "$DB_PROBE_IP" =~ ^[0-9]+(\.[0-9]+){3}$ ]] || { echo "could not resolve database IPv4 before outage: $DB_PROBE_IP" >&2; exit 1; }
"${COMPOSE[@]}" stop db >/dev/null
# Refusal or bounded timeout proves the captured database endpoint is down;
# successful TCP connect is a hard failure.
if ! "${COMPOSE[@]}" exec -e DB_PROBE_IP="$DB_PROBE_IP" -T app node -e "
  const net=require('node:net');
  const socket=net.createConnection({host:process.env.DB_PROBE_IP,port:5432});
  let settled=false;
  const finish=(code,message)=>{
    if(settled) return;
    settled=true;
    console.log(message);
    socket.destroy();
    process.exit(code);
  };
  socket.setTimeout(3000);
  socket.once('connect',()=>finish(1,'DB_UNEXPECTEDLY_REACHABLE'));
  socket.once('timeout',()=>finish(0,'DB_UNAVAILABLE=TIMEOUT'));
  socket.once('error',error=>{
    const unavailable=['ECONNREFUSED','EHOSTUNREACH','ENETUNREACH','ETIMEDOUT'];
    if(unavailable.includes(error.code)) finish(0,'DB_UNAVAILABLE='+error.code);
    else finish(2,'DB_PROBE_ERROR='+(error.code||error.message));
  });
" ; then
  echo "database remained reachable or the outage probe errored" >&2
  exit 1
fi
"${COMPOSE[@]}" up -d db >/dev/null
db_recovered=0
for _ in $(seq 1 60); do
  if "${COMPOSE[@]}" exec -T db pg_isready -U postgres -d "$DB" >/dev/null 2>&1; then db_recovered=1; break; fi
  sleep 2
done
[ "$db_recovered" = "1" ] || { echo "database did not recover after injected outage" >&2; exit 1; }
FAULT_DATA="$( "${COMPOSE[@]}" exec -T db psql -U postgres -d "$DB" -Atqc "SELECT count(*) FROM public.local_acceptance_probe WHERE id=6 AND marker='survives-db-recreate';" )"
[ "$FAULT_DATA" = "1" ] || { echo "database integrity marker missing after outage recovery" >&2; exit 1; }
echo "[acceptance] item 89: isolated app network disconnect and recovery"
APP_CID="$("${COMPOSE[@]}" ps -q app)"
APP_NETWORK="$(docker inspect "$APP_CID" --format '{{range $name, $_ := .NetworkSettings.Networks}}{{$name}}{{end}}')"
[ -n "$APP_CID" ] && [ -n "$APP_NETWORK" ] || { echo "app container/network identity unavailable" >&2; exit 1; }
docker network disconnect "$APP_NETWORK" "$APP_CID"
NETWORK_PROBE="$(docker exec -e DB_PROBE_IP="$DB_PROBE_IP" "$APP_CID" node -e "
  const net=require('node:net');
  const socket=net.createConnection({host:process.env.DB_PROBE_IP,port:5432});
  let settled=false;
  const finish=message=>{if(settled)return;settled=true;console.log(message);socket.destroy();process.exit(0)};
  socket.setTimeout(2500);
  socket.once('connect',()=>finish('NETWORK_OUTAGE_NOT_OBSERVED'));
  socket.once('error',error=>finish('NETWORK_FAILURE='+String(error.code||'SOCKET_ERROR')));
  socket.once('timeout',()=>finish('NETWORK_FAILURE=ETIMEDOUT'));
")"
case "$NETWORK_PROBE" in
  NETWORK_FAILURE=*)
    echo "[acceptance] observed isolated network failure: $NETWORK_PROBE"
    ;;
  NETWORK_OUTAGE_NOT_OBSERVED)
    docker network connect --alias app "$APP_NETWORK" "$APP_CID"
    echo "app retained database connectivity during network disconnect" >&2
    exit 1
    ;;
  *)
    docker network connect --alias app "$APP_NETWORK" "$APP_CID"
    echo "network probe did not return an expected result: $NETWORK_PROBE" >&2
    exit 1
    ;;
esac
docker network connect --alias app "$APP_NETWORK" "$APP_CID"

# Re-read both endpoints after reconnect. The DB container was force-recreated
# earlier in this acceptance run, so using an IP captured before that lifecycle
# boundary can produce a false recovery failure even when the current endpoint is
# healthy. Also assert that app and db are attached to the same Compose network.
DB_CID_AFTER_RECONNECT="$("${COMPOSE[@]}" ps -q db)"
[ -n "$DB_CID_AFTER_RECONNECT" ] || { echo "database container is missing after network reconnect" >&2; exit 1; }
DB_NETWORK_AFTER_RECONNECT="$(docker inspect "$DB_CID_AFTER_RECONNECT" --format '{{range $name, $_ := .NetworkSettings.Networks}}{{$name}}{{end}}')"
DB_RECONNECTED_IP="$(docker inspect "$DB_CID_AFTER_RECONNECT" --format '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}')"
APP_NETWORK_AFTER_RECONNECT="$(docker inspect "$APP_CID" --format '{{range $name, $net := .NetworkSettings.Networks}}{{$name}}={{$net.IPAddress}} {{end}}')"
echo "[acceptance] app network after reconnect: $APP_NETWORK_AFTER_RECONNECT"
echo "[acceptance] database network/IP after reconnect: $DB_NETWORK_AFTER_RECONNECT / $DB_RECONNECTED_IP"
[ "$DB_NETWORK_AFTER_RECONNECT" = "$APP_NETWORK" ] || {
  echo "app and database are no longer attached to the same network" >&2
  exit 1
}
[[ "$DB_RECONNECTED_IP" =~ ^[0-9]+(\.[0-9]+){3}$ ]] || {
  echo "database has no valid IPv4 address after network reconnect: $DB_RECONNECTED_IP" >&2
  exit 1
}

network_recovered=0
last_network_probe="not-run"
for _attempt in $(seq 1 30); do
  if last_network_probe="$(docker exec -e DB_PROBE_IP="$DB_RECONNECTED_IP" "$APP_CID" node -e "
    const net=require('node:net');
    const socket=net.createConnection({host:process.env.DB_PROBE_IP,port:5432});
    let settled=false;
    const finish=(code,message)=>{if(settled)return;settled=true;console.log(message);socket.destroy();process.exit(code)};
    socket.setTimeout(1500);
    socket.once('connect',()=>finish(0,'NETWORK_RECOVERY=CONNECTED'));
    socket.once('error',error=>finish(1,'NETWORK_RECOVERY_FAILURE='+(error.code||error.message)));
    socket.once('timeout',()=>finish(1,'NETWORK_RECOVERY_FAILURE=ETIMEDOUT'));
  " 2>&1)"; then
    network_recovered=1
    echo "[acceptance] $last_network_probe"
    break
  fi
  sleep 2
done
[ "$network_recovered" = "1" ] || {
  echo "app network did not recover after reconnect; last probe: $last_network_probe" >&2
  exit 1
}
FAULT_DATA="$( "${COMPOSE[@]}" exec -T db psql -U postgres -d "$DB" -Atqc "SELECT count(*) FROM public.local_acceptance_probe WHERE id=6 AND marker='survives-db-recreate';" )"
[ "$FAULT_DATA" = "1" ] || { echo "database marker missing after network recovery" >&2; exit 1; }
echo "[acceptance] item 89: app network interruption recovered and database marker remained intact"

echo "[acceptance] item 89: ENOSPC, DNS, network and DB-down injections recovered with data intact"

# --- Item 91: bounded resource pressure in an isolated throwaway container ---
# Verify cgroup-enforced CPU/memory/PID limits and exercise bounded CPU,
# memory and tmpfs writes. This is a disposable CI measurement, not a buyer
# workload or production SLO certification; buyer percentiles and production limits remain open.
echo "[acceptance] item 91: isolated cgroup resource limits"
APP_IMAGE="$(docker compose images -q app | head -n 1)"
[ -n "$APP_IMAGE" ] || { echo "app image is unavailable for resource acceptance" >&2; exit 1; }
docker run --rm --network none --cpus=0.50 --memory=192m --memory-swap=192m --pids-limit=48 --tmpfs /pressure:size=8m "$APP_IMAGE" node -e "
const fs=require('node:fs');
const read=p=>fs.readFileSync(p,'utf8').trim();
const cpu=read('/sys/fs/cgroup/cpu.max').split(/\s+/);
const mem=Number(read('/sys/fs/cgroup/memory.max'));
const pids=Number(read('/sys/fs/cgroup/pids.max'));
if(cpu[0]==='max' || Number(cpu[0])/Number(cpu[1])>0.51) throw Error('CPU_LIMIT_NOT_ENFORCED:'+cpu.join('/'));
if(!Number.isFinite(mem) || mem>201326592) throw Error('MEMORY_LIMIT_NOT_ENFORCED:'+mem);
if(!Number.isFinite(pids) || pids>48) throw Error('PIDS_LIMIT_NOT_ENFORCED:'+pids);
const start=process.hrtime.bigint();
let n=0; for(let i=0;i<2e7;i++) n=(n+i)>>>0;
const cpuMs=Number(process.hrtime.bigint()-start)/1e6;
const buf=Buffer.alloc(4*1024*1024,0x5a);
fs.writeFileSync('/pressure/probe.bin',buf);
const stat=fs.statSync('/pressure/probe.bin');
if(stat.size!==buf.length || n===-1) throw Error('RESOURCE_PROBE_INVALID');
console.log(JSON.stringify({cpuQuota:cpu.join('/'),memoryLimitBytes:mem,pidsLimit:pids,cpuProbeMs:Math.round(cpuMs),memoryProbeBytes:buf.length,tmpfsProbeBytes:stat.size}));
"
echo "[acceptance] item 91: bounded PostgreSQL connection exhaustion and recovery"
docker compose --env-file .env.self-hosted -f docker-compose.self-hosted.yml exec -T app node -e "
const {Client}=require('pg');
(async()=>{
  const config={connectionString:process.env.OPSC_DATABASE_URL,connectionTimeoutMillis:8000};
  const probe=new Client(config);
  await probe.connect();
  const result=await probe.query('SHOW max_connections');
  const maximum=Number(result.rows[0].max_connections);
  await probe.end();
  if(!Number.isInteger(maximum)||maximum<10||maximum>240) throw new Error('UNSUPPORTED_MAX_CONNECTIONS='+maximum);
  const clients=Array.from({length:maximum+20},()=>new Client(config));
  const connected=[];
  const rejected=[];
  const unexpected=[];
  await Promise.all(clients.map(async client=>{
    try { await client.connect(); connected.push(client); }
    catch(error) {
      if(error.code==='53300') rejected.push(error.code);
      else unexpected.push(error.code||error.message);
    }
  }));
  await Promise.allSettled(clients.map(client=>client.end()));
  if(rejected.length<1) throw new Error('CONNECTION_LIMIT_NOT_ENFORCED: max='+maximum+' accepted='+connected.length);
  if(unexpected.length) throw new Error('UNEXPECTED_CONNECTION_ERRORS='+unexpected.slice(0,5).join(','));
  const recovery=new Client(config);
  await recovery.connect();
  await recovery.query('SELECT 1');
  await recovery.end();
  console.log(JSON.stringify({maxConnections:maximum,acceptedBeforeLimit:connected.length,rejectedAtLimit:rejected.length,recovery:'PASS'}));
})().catch(error=>{console.error('CONNECTION_LIMIT_ACCEPTANCE_FAILED',error.code||error.message);process.exit(1)});
"
echo "[acceptance] item 91: PostgreSQL connection cap enforced and recovered"

# --- Item 80: prove the restored application can complete a real business transaction ---
# Bootstrap only this disposable acceptance database after restore, then exercise
# customer/work-order creation through the authenticated HTTP API as the runtime role.
# The preceding item-89 fault drill deliberately terminated PostgreSQL. Recreate
# the disposable app after database recovery so no pre-fault pooled client or
# request session can leak into the independent post-restore authentication test.
echo "[acceptance] restart disposable app after PostgreSQL fault recovery"
"${COMPOSE[@]}" up -d --no-deps --force-recreate app >/dev/null
app_restarted_healthy=0
for attempt in $(seq 1 30); do
  if "${COMPOSE[@]}" exec -T app node -e "require('node:http').get('http://127.0.0.1:3000/api/health',r=>process.exit(r.statusCode===200?0:1)).on('error',()=>process.exit(1))" >/dev/null 2>&1; then
    app_restarted_healthy=1
    break
  fi
  sleep 2
done
[ "$app_restarted_healthy" -eq 1 ] || { echo "POST_RESTORE_APP_RESTART_FAILED" >&2; "${COMPOSE[@]}" logs --no-color --tail=120 app >&2 || true; exit 1; }
echo "[acceptance] post-fault app restart and health gate passed"

echo "[acceptance] item 80: post-restore authenticated business transaction"
USERS_BEFORE="$(${COMPOSE[@]} exec -T db psql -U postgres -d "$DB" -Atqc "SELECT count(*) FROM public.users;")"
[ "$USERS_BEFORE" = "0" ] || { echo "business acceptance requires a virgin restored identity store (users=$USERS_BEFORE)" >&2; exit 1; }
BOOTSTRAP_DB_PASSWORD="$(openssl rand -hex 24)"
BOOTSTRAP_OWNER_PASSWORD="$(openssl rand -hex 24)"
BOOTSTRAP_OWNER_EMAIL="restore-acceptance-${GITHUB_RUN_ID:-local}@example.invalid"
BOOTSTRAP_ORG_NAME="OpsCore Restore Acceptance ${GITHUB_RUN_ID:-local}"
# This LOGIN grant exists only inside the disposable CI database. The role remains
# non-superuser and BYPASSRLS, as required by the strict bootstrap policy.
"${COMPOSE[@]}" exec -T db psql -U postgres -d postgres -v ON_ERROR_STOP=1 -v bootstrap_password="$BOOTSTRAP_DB_PASSWORD" <<'SQL'
ALTER ROLE neondb_owner WITH LOGIN PASSWORD :'bootstrap_password';
SQL
BOOTSTRAP_URL="postgresql://neondb_owner:$BOOTSTRAP_DB_PASSWORD@db:5432/$DB?sslmode=verify-full&sslrootcert=/run/secrets/postgres-ca.crt"
"${COMPOSE[@]}" exec -T \
  -e NODE_ENV=development \
  -e OPSC_BOOTSTRAP_DATABASE_URL="$BOOTSTRAP_URL" \
  -e OPSC_BOOTSTRAP_ORG_NAME="$BOOTSTRAP_ORG_NAME" \
  -e OPSC_BOOTSTRAP_CEO_EMAIL="$BOOTSTRAP_OWNER_EMAIL" \
  -e OPSC_BOOTSTRAP_CEO_PASSWORD="$BOOTSTRAP_OWNER_PASSWORD" \
  app node scripts/bootstrap.js >/dev/null
"${COMPOSE[@]}" exec -T db psql -U postgres -d postgres -v ON_ERROR_STOP=1 -c 'ALTER ROLE neondb_owner WITH NOLOGIN;' >/dev/null
# Safe identity diagnostics: no password or hash material is emitted.
"${COMPOSE[@]}" exec -T db psql -U postgres -d "$DB" -v ON_ERROR_STOP=1 -v owner_email="$BOOTSTRAP_OWNER_EMAIL" <<'SQL'
SELECT 'RESTORE_IDENTITY_ROWS=' || count(*) FROM public.users WHERE email = :'owner_email' AND status = 'active';
SELECT 'RESTORE_LOGIN_CANDIDATE=' || coalesce((SELECT status || ':' || email FROM public.opscore_resolve_login_candidate(:'owner_email')), 'NONE');
SELECT 'RESTORE_MEMBERSHIP_ROWS=' || count(*) FROM public.memberships WHERE user_id = (SELECT id FROM public.users WHERE email = :'owner_email');
SQL
"${COMPOSE[@]}" exec -T \
  -e OPSC_ACCEPTANCE_OWNER_EMAIL="$BOOTSTRAP_OWNER_EMAIL" \
  -e OPSC_ACCEPTANCE_OWNER_PASSWORD="$BOOTSTRAP_OWNER_PASSWORD" \
  app node -e "
(async()=>{
  const base='http://127.0.0.1:3000';
  const login=await fetch(base+'/api/v1/auth/login',{
    method:'POST',
    headers:{'content-type':'application/json',origin:base},
    body:JSON.stringify({email:process.env.OPSC_ACCEPTANCE_OWNER_EMAIL,password:process.env.OPSC_ACCEPTANCE_OWNER_PASSWORD})
  });
  const loginData=await login.json().catch(()=>({}));
  if(!login.ok) throw new Error('POST_RESTORE_LOGIN_FAILED:'+login.status+':'+JSON.stringify(loginData));
  const cookie=String(login.headers.get('set-cookie')||'').split(';')[0];
  if(!cookie.startsWith('__Host-opscore_session=')) throw new Error('POST_RESTORE_SESSION_COOKIE_MISSING');
  async function request(path,body){
    const response=await fetch(base+path,{
      method:'POST',
      headers:{'content-type':'application/json',cookie,origin:base},
      body:JSON.stringify(body)
    });
    const data=await response.json().catch(()=>({}));
    if(!response.ok) throw new Error('POST_RESTORE_API_FAILED:'+path+':'+response.status+':'+JSON.stringify(data));
    return data;
  }
  const stamp=Date.now();
  const customer=await request('/api/v1/customers',{
    name:'Restore Acceptance Customer '+stamp,
    email:'restore-'+stamp+'@example.invalid'
  });
  if(!customer.id) throw new Error('POST_RESTORE_CUSTOMER_ID_MISSING');
  const workOrder=await request('/api/v1/work-orders',{
    title:'Post-restore business transaction '+stamp,
    customerId:customer.id,
    description:'Created through authenticated OpsCore HTTP API after paired database and attachment restore.'
  });
  if(!workOrder.id) throw new Error('POST_RESTORE_WORK_ORDER_ID_MISSING');
  const read=await fetch(base+'/api/v1/work-orders/'+encodeURIComponent(workOrder.id),{
    headers:{cookie,accept:'application/json'}
  });
  const verified=await read.json().catch(()=>({}));
  if(!read.ok || verified.id!==workOrder.id) throw new Error('POST_RESTORE_WORK_ORDER_READBACK_FAILED:'+read.status);
  console.log('BUSINESS_RESTORE_ACCEPTANCE_PASS='+JSON.stringify({customerId:customer.id,workOrderId:workOrder.id,readback:true}));
})().catch(error=>{console.error(error.stack||error);process.exit(1)});
" || {
  echo "[acceptance] authenticated post-restore business transaction failed; safe app diagnostics:" >&2
  "${COMPOSE[@]}" logs --no-color --tail=200 app 2>&1 | grep -A 3 -E 'auth\.login\.failed|auth\.login\.rate_limit_failed|auth\.login\.provider_gate_failed|http\.request\.failed|postgres_tenant_session_bind_failed|SIGNED_SESSION_PRINCIPAL_REQUIRED|DATABASE_SECURITY_CONTEXT_FAILED|PG_SYNC_|BOOTSTRAP_' | tail -n 60 >&2 || true
  exit 1
}
RESTORED_ATTACHMENT="$(${COMPOSE[@]} exec -T app sh -c 'cat /var/lib/opscore/files/.opscore/active/local-acceptance-attachment.txt' | tr -d '\r')"
[ "$RESTORED_ATTACHMENT" = "sentinel-before-recreate" ] || { echo "attachment changed during post-restore business transaction" >&2; exit 1; }
echo "[acceptance] item 80: restored attachment remained readable and authenticated customer/work-order transaction passed"

echo "[acceptance] PASS: real Compose install, health, pg_dump verification, staged restore, retained rollback DB, and data recovery"
;" )"
[ "$M128_LEDGER" = "$EXPECTED_M128_SHA" ] || { echo "migration 128 ledger digest does not match exact source: $M128_LEDGER" >&2; exit 1; }
M128_RLS="$( "${COMPOSE[@]}" exec -T db psql -U postgres -d "$DB" -Atqc "SELECT relrowsecurity::int || ':' || relforcerowsecurity::int FROM pg_class WHERE oid='public.login_throttle'::regclass;" )"
[ "$M128_RLS" = "1:1" ] || { echo "migration 128 login_throttle RLS/FORCE RLS invalid: $M128_RLS" >&2; exit 1; }
M128_POLICY="$( "${COMPOSE[@]}" exec -T db psql -U postgres -d "$DB" -Atqc "SELECT count(*) FROM pg_policies WHERE schemaname='public' AND tablename='login_throttle' AND policyname='opscore_system_table_guard' AND cmd='ALL' AND roles @> ARRAY['opscore_runtime']::name[] AND coalesce(qual,'') IN ('true','(true)') AND coalesce(with_check,'') IN ('true','(true)');" )"
[ "$M128_POLICY" = "1" ] || { echo "migration 128 runtime system-table policy missing or too broad: $M128_POLICY" >&2; exit 1; }
M128_GRANTS="$( "${COMPOSE[@]}" exec -T db psql -U postgres -d "$DB" -Atqc "SELECT (has_table_privilege('opscore_runtime','public.login_throttle','SELECT') AND has_table_privilege('opscore_runtime','public.login_throttle','INSERT') AND has_table_privilege('opscore_runtime','public.login_throttle','UPDATE') AND has_table_privilege('opscore_runtime','public.login_throttle','DELETE'))::int;" )"
[ "$M128_GRANTS" = "1" ] || { echo "migration 128 runtime CRUD grants missing: $M128_GRANTS" >&2; exit 1; }
M128_RUNTIME_READ="$( "${COMPOSE[@]}" exec -T db psql -U postgres -d "$DB" -Atqc "SET ROLE opscore_runtime; SELECT count(*) >= 0 FROM public.login_throttle; RESET ROLE;" | tail -n 1 )"
[ "$M128_RUNTIME_READ" = "t" ] || { echo "migration 128 runtime role cannot read its RLS-guarded system table: $M128_RUNTIME_READ" >&2; exit 1; }
echo "[acceptance] MIGRATION_128_POSTGRES18_RLS_GRANTS_PASS"

echo "[acceptance] create pre-backup sentinel"
"${COMPOSE[@]}" exec -T db psql -U postgres -d "$DB" -v ON_ERROR_STOP=1 -c \
  "CREATE TABLE public.local_acceptance_probe (id integer PRIMARY KEY, marker text NOT NULL); INSERT INTO public.local_acceptance_probe VALUES (1, 'before-backup');" >/dev/null

echo "[acceptance] seed one real attachment so the paired bundle carries its file component"
# Paired-bundle policy refuses a database-only artifact at pack time
# (ATTACHMENT_ARCHIVE_MISSING). A fresh install legitimately has an empty
# attachment generation, so the fixture must create the first attachment
# BEFORE the first backup, not after it.
"${COMPOSE[@]}" exec -T app sh -c 'mkdir -p /var/lib/opscore/files && printf "sentinel-before-recreate" > /var/lib/opscore/files/.opscore/active/local-acceptance-attachment.txt'

echo "[acceptance] create and verify backup"
./../install.sh --backup
BACKUP="$(find backups -maxdepth 1 -type f -name 'opscore-[0-9]*.bundle.aesgcm' -print | sort | tail -n 1)"
[ -n "$BACKUP" ] && [ -s "$BACKUP" ] || { echo "backup artifact missing/empty" >&2; exit 1; }

echo "[acceptance] mutate DB after backup"
"${COMPOSE[@]}" exec -T db psql -U postgres -d "$DB" -v ON_ERROR_STOP=1 -c \
  "INSERT INTO public.local_acceptance_probe VALUES (2, 'after-backup');" >/dev/null

echo "[acceptance] restore verified archive and run post-restore health gate"
if ! ./../install.sh --restore "$BACKUP" --yes; then
  echo "[acceptance] restore failed; migration and service diagnostics:" >&2
  "${COMPOSE[@]}" logs --no-color --tail=300 migrate app db >&2 || true
  exit 1
fi

COUNT="$("${COMPOSE[@]}" exec -T db psql -U postgres -d "$DB" -Atqc \
  "SELECT count(*) FROM public.local_acceptance_probe WHERE id=1 AND marker='before-backup';")"
[ "$COUNT" = "1" ] || { echo "restore did not recover the backup sentinel (count=$COUNT)" >&2; exit 1; }
EXTRA="$("${COMPOSE[@]}" exec -T db psql -U postgres -d "$DB" -Atqc \
  "SELECT count(*) FROM public.local_acceptance_probe WHERE id=2;")"
[ "$EXTRA" = "0" ] || { echo "restore unexpectedly retained post-backup mutation (count=$EXTRA)" >&2; exit 1; }

ROLLBACK_COUNT="$("${COMPOSE[@]}" exec -T db psql -U postgres -d postgres -Atqc \
  "SELECT count(*) FROM pg_database WHERE datname LIKE '${DB:0:20}_before_%';")"
[ "$ROLLBACK_COUNT" -ge 1 ] || { echo "restore did not retain the pre-restore database" >&2; exit 1; }

# --- Attachment durability: the file root must survive container recreation ---
# The app container is disposable; a filesystem write inside the container layer is
# lost on replace, so this proves the named volume plus the file component of the
# backup actually protect stored attachments.
echo "[acceptance] attachment volume: write sentinel outside the container layer"
COMPOSE=(docker compose --env-file .env.self-hosted -f docker-compose.self-hosted.yml)
"${COMPOSE[@]}" exec -T app sh -c 'mkdir -p /var/lib/opscore/files && printf "sentinel-before-recreate" > /var/lib/opscore/files/.opscore/active/local-acceptance-attachment.txt'

echo "[acceptance] attachment volume: recreate the app container"
"${COMPOSE[@]}" up -d --force-recreate --no-deps app >/dev/null
# The recreated container needs a moment before it serves traffic; poll the
# in-container health endpoint instead of assuming the first probe wins.
recreated_healthy=0
for _attempt in $(seq 1 60); do
  if "${COMPOSE[@]}" exec -T app node -e "require('node:http').get('http://127.0.0.1:3000/api/health',r=>process.exit(r.statusCode===200?0:1)).on('error',()=>process.exit(1))" >/dev/null 2>&1; then
    recreated_healthy=1; break
  fi
  sleep 2
done
[ "$recreated_healthy" = "1" ] || { echo "recreated app container never became healthy" >&2; exit 1; }
SURVIVOR="$("${COMPOSE[@]}" exec -T app sh -c 'cat /var/lib/opscore/files/.opscore/active/local-acceptance-attachment.txt' | tr -d '\r')"
[ "$SURVIVOR" = "sentinel-before-recreate" ] || { echo "attachment did not survive app container recreation (got: $SURVIVOR)" >&2; exit 1; }

echo "[acceptance] attachment volume: file component is included in backup and restored"
./../install.sh --backup
FILES_BUNDLE="$(find backups -maxdepth 1 -type f -name 'opscore-[0-9]*.bundle.aesgcm' -print | sort | tail -n 1)"
[ -n "$FILES_BUNDLE" ] && [ -s "$FILES_BUNDLE" ] || { echo "attachment-inclusive encrypted bundle missing/empty" >&2; exit 1; }
./../install.sh --restore "$FILES_BUNDLE" --yes
RESTORED="$("${COMPOSE[@]}" exec -T app sh -c 'cat /var/lib/opscore/files/.opscore/active/local-acceptance-attachment.txt' | tr -d '\r')"
[ "$RESTORED" = "sentinel-before-recreate" ] || { echo "attachment was not restored from the backup file component (got: $RESTORED)" >&2; exit 1; }


# --- Interrupted compensation recovery: crash after candidate DB is moved back to staging ---
# Start with live-only markers that do not exist in FILES_BUNDLE. The recovery path
# must restore this pre-restore DB and attachment generation, not the bundle candidate.
echo "[acceptance] recovery fault injection: add live-only DB and attachment markers"
"${COMPOSE[@]}" exec -T db psql -U postgres -d "$DB" -v ON_ERROR_STOP=1 -c \
  "INSERT INTO public.local_acceptance_probe VALUES (3, 'live-before-recovery');" >/dev/null
"${COMPOSE[@]}" exec -T app sh -c 'printf "live-before-recovery" > /var/lib/opscore/files/.opscore/active/recovery-live-attachment.txt'
RECOVERY_STAMP="$(date -u +%s)"
RECOVERY_STAGE="${DB:0:20}_fault_stage_${RECOVERY_STAMP}"
RECOVERY_BACKUP="${DB:0:20}_fault_before_${RECOVERY_STAMP}"
"${COMPOSE[@]}" stop app webhook-worker >/dev/null
"${COMPOSE[@]}" exec -T db createdb -U postgres --template=template0 --owner=neondb_owner "$RECOVERY_STAGE"
if ! cat "$FILES_BUNDLE" |
     "${COMPOSE[@]}" run --rm --no-deps -T \
       -e "OPSC_RESTORE_DATABASE_NAME=$DB" \
       -e "OPSC_RESTORE_STAGING_DATABASE_NAME=$RECOVERY_STAGE" \
       -e "OPSC_RESTORE_PREVIOUS_DATABASE_NAME=$RECOVERY_BACKUP" \
       -e "OPSC_RESTORE_PREVIOUS_APP_RUNNING=1" \
       -e "OPSC_RESTORE_PREVIOUS_WEBHOOK_WORKER_RUNNING=0" \
       backup-tools node scripts/self-hosted-backup-bundle.js unpack |
     "${COMPOSE[@]}" exec -T db pg_restore -U postgres -d "$RECOVERY_STAGE"; then
  echo "fault-injection bundle could not be staged" >&2
  exit 1
fi
STAGE_LIVE_MARKER="$("${COMPOSE[@]}" exec -T db psql -U postgres -d "$RECOVERY_STAGE" -Atqc \
  "SELECT count(*) FROM public.local_acceptance_probe WHERE id=3;")"
[ "$STAGE_LIVE_MARKER" = "0" ] || { echo "fault-injection stage unexpectedly contains post-backup DB marker" >&2; exit 1; }
"${COMPOSE[@]}" exec -T db psql -U postgres -d postgres -v ON_ERROR_STOP=1 -c \
  "ALTER DATABASE \"$DB\" RENAME TO \"$RECOVERY_BACKUP\";" >/dev/null
"${COMPOSE[@]}" exec -T db psql -U postgres -d postgres -v ON_ERROR_STOP=1 -c \
  "ALTER DATABASE \"$RECOVERY_STAGE\" RENAME TO \"$DB\";" >/dev/null
"${COMPOSE[@]}" run --rm --no-deps -T backup-tools node scripts/self-hosted-storage-layout.js switch >/dev/null
"${COMPOSE[@]}" run --rm --no-deps -T backup-tools node scripts/self-hosted-storage-layout.js mark-rollback >/dev/null
# Simulate process death after the candidate was renamed back to staging, but
# before the previous DB was renamed from RECOVERY_BACKUP to the live DB name.
"${COMPOSE[@]}" exec -T db psql -U postgres -d postgres -v ON_ERROR_STOP=1 -c \
  "ALTER DATABASE \"$DB\" RENAME TO \"$RECOVERY_STAGE\";" >/dev/null
if "${COMPOSE[@]}" run --rm --no-deps -T backup-tools node scripts/self-hosted-storage-layout.js assert-ready >/dev/null 2>&1; then
  echo "application storage gate accepted a ROLLING_BACK journal" >&2
  exit 1
fi
echo "[acceptance] recovery fault injection: resume ROLLING_BACK from database catalog state"
./../install.sh --recover-restore
RECOVERED_LIVE_MARKER="$("${COMPOSE[@]}" exec -T db psql -U postgres -d "$DB" -Atqc \
  "SELECT count(*) FROM public.local_acceptance_probe WHERE id=3 AND marker='live-before-recovery';")"
[ "$RECOVERED_LIVE_MARKER" = "1" ] || { echo "recovery did not restore pre-restore database after injected interruption" >&2; exit 1; }
RECOVERED_ATTACHMENT="$("${COMPOSE[@]}" exec -T app sh -c 'cat /var/lib/opscore/files/.opscore/active/recovery-live-attachment.txt' | tr -d '\r')"
[ "$RECOVERED_ATTACHMENT" = "live-before-recovery" ] || { echo "recovery did not restore pre-restore attachment generation" >&2; exit 1; }
RECOVERY_JOURNAL="$("${COMPOSE[@]}" run --rm --no-deps -T backup-tools node scripts/self-hosted-storage-layout.js recover-info)"
[ "$RECOVERY_JOURNAL" = "NO_RESTORE_PENDING" ] || { echo "recovery journal was not durably finalized" >&2; exit 1; }
RECOVERY_DB_RESIDUE="$("${COMPOSE[@]}" exec -T db psql -U postgres -d postgres -Atqc \
  "SELECT count(*) FROM pg_database WHERE datname IN ('$RECOVERY_STAGE','$RECOVERY_BACKUP');")"
[ "$RECOVERY_DB_RESIDUE" = "0" ] || { echo "recovery left staging/backup DB residue ($RECOVERY_DB_RESIDUE)" >&2; exit 1; }

# Second retry boundary: the old DB is already live again, while its journal and
# candidate staging DB still exist. Recovery must recognize this as an idempotent
# post-DB-rollback state and finish the attachment-pointer rollback.
echo "[acceptance] recovery fault injection: retry after previous DB rename completed"
"${COMPOSE[@]}" exec -T db psql -U postgres -d "$DB" -v ON_ERROR_STOP=1 -c \
  "INSERT INTO public.local_acceptance_probe VALUES (4, 'live-before-second-recovery');" >/dev/null
"${COMPOSE[@]}" exec -T app sh -c 'printf "live-before-second-recovery" > /var/lib/opscore/files/.opscore/active/recovery-second-attachment.txt'
RECOVERY_STAMP_2="$(date -u +%s)"
RECOVERY_STAGE_2="${DB:0:20}_fault2_stage_${RECOVERY_STAMP_2}"
RECOVERY_BACKUP_2="${DB:0:20}_fault2_before_${RECOVERY_STAMP_2}"
"${COMPOSE[@]}" stop app webhook-worker >/dev/null
"${COMPOSE[@]}" exec -T db createdb -U postgres --template=template0 --owner=neondb_owner "$RECOVERY_STAGE_2"
if ! cat "$FILES_BUNDLE" |
     "${COMPOSE[@]}" run --rm --no-deps -T \
       -e "OPSC_RESTORE_DATABASE_NAME=$DB" \
       -e "OPSC_RESTORE_STAGING_DATABASE_NAME=$RECOVERY_STAGE_2" \
       -e "OPSC_RESTORE_PREVIOUS_DATABASE_NAME=$RECOVERY_BACKUP_2" \
       -e "OPSC_RESTORE_PREVIOUS_APP_RUNNING=1" \
       -e "OPSC_RESTORE_PREVIOUS_WEBHOOK_WORKER_RUNNING=0" \
       backup-tools node scripts/self-hosted-backup-bundle.js unpack |
     "${COMPOSE[@]}" exec -T db pg_restore -U postgres -d "$RECOVERY_STAGE_2"; then
  echo "second fault-injection bundle could not be staged" >&2
  exit 1
fi
"${COMPOSE[@]}" exec -T db psql -U postgres -d postgres -v ON_ERROR_STOP=1 -c \
  "ALTER DATABASE \"$DB\" RENAME TO \"$RECOVERY_BACKUP_2\";" >/dev/null
"${COMPOSE[@]}" exec -T db psql -U postgres -d postgres -v ON_ERROR_STOP=1 -c \
  "ALTER DATABASE \"$RECOVERY_STAGE_2\" RENAME TO \"$DB\";" >/dev/null
"${COMPOSE[@]}" run --rm --no-deps -T backup-tools node scripts/self-hosted-storage-layout.js switch >/dev/null
"${COMPOSE[@]}" run --rm --no-deps -T backup-tools node scripts/self-hosted-storage-layout.js mark-rollback >/dev/null
# Replay the first two compensating database renames, then simulate process death
# before deleting the stage DB and restoring the previous attachment generation.
"${COMPOSE[@]}" exec -T db psql -U postgres -d postgres -v ON_ERROR_STOP=1 -c \
  "ALTER DATABASE \"$DB\" RENAME TO \"$RECOVERY_STAGE_2\";" >/dev/null
"${COMPOSE[@]}" exec -T db psql -U postgres -d postgres -v ON_ERROR_STOP=1 -c \
  "ALTER DATABASE \"$RECOVERY_BACKUP_2\" RENAME TO \"$DB\";" >/dev/null
if "${COMPOSE[@]}" run --rm --no-deps -T backup-tools node scripts/self-hosted-storage-layout.js assert-ready >/dev/null 2>&1; then
  echo "application storage gate accepted the post-DB-rollback ROLLING_BACK journal" >&2
  exit 1
fi
./../install.sh --recover-restore
RECOVERED_SECOND_MARKER="$("${COMPOSE[@]}" exec -T db psql -U postgres -d "$DB" -Atqc \
  "SELECT count(*) FROM public.local_acceptance_probe WHERE id=4 AND marker='live-before-second-recovery';")"
[ "$RECOVERED_SECOND_MARKER" = "1" ] || { echo "retry lost pre-restore DB after the old DB was already restored" >&2; exit 1; }
RECOVERED_SECOND_ATTACHMENT="$("${COMPOSE[@]}" exec -T app sh -c 'cat /var/lib/opscore/files/.opscore/active/recovery-second-attachment.txt' | tr -d '\r')"
[ "$RECOVERED_SECOND_ATTACHMENT" = "live-before-second-recovery" ] || { echo "retry did not restore the previous attachment generation at the second boundary" >&2; exit 1; }
RECOVERY_JOURNAL_2="$("${COMPOSE[@]}" run --rm --no-deps -T backup-tools node scripts/self-hosted-storage-layout.js recover-info)"
[ "$RECOVERY_JOURNAL_2" = "NO_RESTORE_PENDING" ] || { echo "second recovery journal remains pending" >&2; exit 1; }
RECOVERY_DB_RESIDUE_2="$("${COMPOSE[@]}" exec -T db psql -U postgres -d postgres -Atqc \
  "SELECT count(*) FROM pg_database WHERE datname IN ('$RECOVERY_STAGE_2','$RECOVERY_BACKUP_2');")"
[ "$RECOVERY_DB_RESIDUE_2" = "0" ] || { echo "second recovery left staging/backup DB residue ($RECOVERY_DB_RESIDUE_2)" >&2; exit 1; }


# Third retry boundary: the candidate DB is live and previous DB is under its
# backup name, but no rollback DDL has run yet. Exercise the helper's first
# compensating rename (candidate -> staging) and the following previous DB rename.
echo "[acceptance] recovery fault injection: rollback before the first compensating DB rename"
"${COMPOSE[@]}" exec -T db psql -U postgres -d "$DB" -v ON_ERROR_STOP=1 -c \
  "INSERT INTO public.local_acceptance_probe VALUES (5, 'live-before-third-recovery');" >/dev/null
"${COMPOSE[@]}" exec -T app sh -c 'printf "live-before-third-recovery" > /var/lib/opscore/files/.opscore/active/recovery-third-attachment.txt'
RECOVERY_STAMP_3="$(date -u +%s)"
RECOVERY_STAGE_3="${DB:0:20}_fault3_stage_${RECOVERY_STAMP_3}"
RECOVERY_BACKUP_3="${DB:0:20}_fault3_before_${RECOVERY_STAMP_3}"
"${COMPOSE[@]}" stop app webhook-worker >/dev/null
"${COMPOSE[@]}" exec -T db createdb -U postgres --template=template0 --owner=neondb_owner "$RECOVERY_STAGE_3"
if ! cat "$FILES_BUNDLE" |
     "${COMPOSE[@]}" run --rm --no-deps -T \
       -e "OPSC_RESTORE_DATABASE_NAME=$DB" \
       -e "OPSC_RESTORE_STAGING_DATABASE_NAME=$RECOVERY_STAGE_3" \
       -e "OPSC_RESTORE_PREVIOUS_DATABASE_NAME=$RECOVERY_BACKUP_3" \
       -e "OPSC_RESTORE_PREVIOUS_APP_RUNNING=1" \
       -e "OPSC_RESTORE_PREVIOUS_WEBHOOK_WORKER_RUNNING=0" \
       backup-tools node scripts/self-hosted-backup-bundle.js unpack |
     "${COMPOSE[@]}" exec -T db pg_restore -U postgres -d "$RECOVERY_STAGE_3"; then
  echo "third fault-injection bundle could not be staged" >&2
  exit 1
fi
"${COMPOSE[@]}" exec -T db psql -U postgres -d postgres -v ON_ERROR_STOP=1 -c \
  "ALTER DATABASE \"$DB\" RENAME TO \"$RECOVERY_BACKUP_3\";" >/dev/null
"${COMPOSE[@]}" exec -T db psql -U postgres -d postgres -v ON_ERROR_STOP=1 -c \
  "ALTER DATABASE \"$RECOVERY_STAGE_3\" RENAME TO \"$DB\";" >/dev/null
"${COMPOSE[@]}" run --rm --no-deps -T backup-tools node scripts/self-hosted-storage-layout.js switch >/dev/null
"${COMPOSE[@]}" run --rm --no-deps -T backup-tools node scripts/self-hosted-storage-layout.js mark-rollback >/dev/null
# Simulate interruption immediately after the durable rollback intent, before any
# compensation. The recoverer must move the candidate aside, restore the old DB,
# remove the staging candidate, and switch attachments back as one safe sequence.
if "${COMPOSE[@]}" run --rm --no-deps -T backup-tools node scripts/self-hosted-storage-layout.js assert-ready >/dev/null 2>&1; then
  echo "application storage gate accepted ROLLING_BACK before compensation" >&2
  exit 1
fi
./../install.sh --recover-restore
RECOVERED_THIRD_MARKER="$("${COMPOSE[@]}" exec -T db psql -U postgres -d "$DB" -Atqc \
  "SELECT count(*) FROM public.local_acceptance_probe WHERE id=5 AND marker='live-before-third-recovery';")"
[ "$RECOVERED_THIRD_MARKER" = "1" ] || { echo "first rollback compensation lost pre-restore DB" >&2; exit 1; }
RECOVERED_THIRD_ATTACHMENT="$("${COMPOSE[@]}" exec -T app sh -c 'cat /var/lib/opscore/files/.opscore/active/recovery-third-attachment.txt' | tr -d '\r')"
[ "$RECOVERED_THIRD_ATTACHMENT" = "live-before-third-recovery" ] || { echo "first rollback compensation did not restore previous attachments" >&2; exit 1; }
RECOVERY_JOURNAL_3="$("${COMPOSE[@]}" run --rm --no-deps -T backup-tools node scripts/self-hosted-storage-layout.js recover-info)"
[ "$RECOVERY_JOURNAL_3" = "NO_RESTORE_PENDING" ] || { echo "third recovery journal remains pending" >&2; exit 1; }
RECOVERY_DB_RESIDUE_3="$("${COMPOSE[@]}" exec -T db psql -U postgres -d postgres -Atqc \
  "SELECT count(*) FROM pg_database WHERE datname IN ('$RECOVERY_STAGE_3','$RECOVERY_BACKUP_3');")"
[ "$RECOVERY_DB_RESIDUE_3" = "0" ] || { echo "third recovery left staging/backup DB residue ($RECOVERY_DB_RESIDUE_3)" >&2; exit 1; }


# --- Item 86: recreate the database container without losing data ---
# The DB volume is the durable unit; replacing the container must keep the schema
# and the rows, and the application must come back healthy against the same data.
echo "[acceptance] db container recreate: record a marker before replacement"
"${COMPOSE[@]}" exec -T db psql -U postgres -d "$DB" -v ON_ERROR_STOP=1 -c \
  "INSERT INTO public.local_acceptance_probe VALUES (6, 'survives-db-recreate');" >/dev/null
DB_CID="$("${COMPOSE[@]}" ps -q db)"
[ -n "$DB_CID" ] || { echo "database container is not running before the recreate test" >&2; exit 1; }
DB_MOUNT="$(docker inspect -f '{{range .Mounts}}{{.Name}}{{end}}' "$DB_CID")"
[ -n "$DB_MOUNT" ] || { echo "database container has no named volume; data could not survive replacement" >&2; exit 1; }
"${COMPOSE[@]}" up -d --force-recreate --no-deps db >/dev/null
db_ready=0
for _ in $(seq 1 60); do
  if "${COMPOSE[@]}" exec -T db pg_isready -U postgres >/dev/null 2>&1; then db_ready=1; break; fi
  sleep 2
done
[ "$db_ready" = "1" ] || { echo "recreated database container never became ready" >&2; exit 1; }
DB_RECREATE_MARKER="$("${COMPOSE[@]}" exec -T db psql -U postgres -d "$DB" -Atqc \
  "SELECT count(*) FROM public.local_acceptance_probe WHERE id=6 AND marker='survives-db-recreate';")"
[ "$DB_RECREATE_MARKER" = "1" ] || { echo "database data did not survive db container recreation (got: $DB_RECREATE_MARKER)" >&2; exit 1; }
"${COMPOSE[@]}" up -d --no-deps app webhook-worker >/dev/null
app_ready=0
for _ in $(seq 1 60); do
  if "${COMPOSE[@]}" exec -T app node -e "require('node:http').get('http://127.0.0.1:3000/api/health',r=>process.exit(r.statusCode===200?0:1)).on('error',()=>process.exit(1))" >/dev/null 2>&1; then app_ready=1; break; fi
  sleep 2
done
[ "$app_ready" = "1" ] || { echo "application did not return to health after db container recreation" >&2; exit 1; }
echo "[acceptance] db container recreate: data ($DB_MOUNT) and application health preserved"

# --- Item 84 proxy: every long-lived service must declare a restart policy ---
# A hosted runner cannot reboot a kernel, so the declared policies are verified here
# and the daemon restart below exercises the recovery path they control. Both are a
# proxy for host reboot, not a substitute: the real proof needs a rebootable machine.
echo "[acceptance] restart policy declaration"
for svc in app db caddy; do
  cid="$("${COMPOSE[@]}" ps -q "$svc")"
  [ -n "$cid" ] || { echo "service $svc has no running container" >&2; exit 1; }
  policy="$(docker inspect -f '{{.HostConfig.RestartPolicy.Name}}' "$cid")"
  case "$policy" in
    always|unless-stopped|on-failure) echo "  $svc restart=$policy (survives daemon restart)" ;;
    *) echo "service $svc has restart policy '$policy', which will not survive a host reboot" >&2; exit 1 ;;
  esac
done

if [ "${OPSC_ACCEPTANCE_DAEMON_RESTART:-0}" = "1" ]; then
  echo "[acceptance] daemon restart proxy: restarting Docker and expecting the declared policies to recover the stack"
  sudo systemctl restart docker || { echo "docker daemon restart failed" >&2; exit 1; }
  for _ in $(seq 1 60); do
    if docker info >/dev/null 2>&1; then break; fi
    sleep 2
  done
  "${COMPOSE[@]}" up -d >/dev/null
  daemon_ready=0
  for _ in $(seq 1 90); do
    if "${COMPOSE[@]}" exec -T app node -e "require('node:http').get('http://127.0.0.1:3000/api/health',r=>process.exit(r.statusCode===200?0:1)).on('error',()=>process.exit(1))" >/dev/null 2>&1; then daemon_ready=1; break; fi
    sleep 2
  done
  [ "$daemon_ready" = "1" ] || { echo "stack did not recover after docker daemon restart" >&2; exit 1; }
  DAEMON_MARKER="$("${COMPOSE[@]}" exec -T db psql -U postgres -d "$DB" -Atqc \
    "SELECT count(*) FROM public.local_acceptance_probe WHERE id=6;")"
  [ "$DAEMON_MARKER" = "1" ] || { echo "data was lost across the daemon restart" >&2; exit 1; }
  echo "[acceptance] daemon restart proxy: stack healthy again with data intact"
fi


# --- Item 89: isolated disk-full, DNS-failure and DB-down fault matrix ---
# All fault injection is confined to this disposable Compose project and a
# throwaway container. No host filesystem, customer service, or production DB
# is touched. Each failure must be bounded and the stack must recover intact.
echo "[acceptance] item 89: isolated ENOSPC fault injection"
FAULT_IMAGE="$(docker compose images -q app | head -n 1)"
[ -n "$FAULT_IMAGE" ] || { echo "fault test app image is unavailable" >&2; exit 1; }
docker run --rm --network none --tmpfs /fault:size=1m "$FAULT_IMAGE" node -e "
const fs=require('node:fs');
try {
  fs.writeFileSync('/fault/fill', Buffer.alloc(4*1024*1024, 0x5a));
  console.error('ENOSPC injection unexpectedly wrote beyond the 1 MiB tmpfs limit');
  process.exit(1);
} catch (error) {
  if (error.code !== 'ENOSPC') {
    console.error('fault probe failed for a reason other than ENOSPC:', error.code || error.message);
    process.exit(2);
  }
  console.log('ENOSPC=' + error.code);
}
"
echo "[acceptance] ENOSPC observed in disposable 1 MiB tmpfs"

echo "[acceptance] item 89: isolated DNS failure"
"${COMPOSE[@]}" exec -T app node -e "
const dns=require('node:dns').promises;
dns.lookup('opscore-intentionally-absent.invalid').then(
  ()=>{console.error('unexpected DNS resolution');process.exit(1)},
  e=>{if(e.code!=='ENOTFOUND' && e.code!=='EAI_AGAIN'){console.error(e.code);process.exit(2)};console.log('DNS_FAILURE='+e.code)}
)
"

echo "[acceptance] item 89: database-down failure detection and recovery"
# Resolve the service address while Compose DNS is still available. Stopping a
# Compose service can remove its DNS alias; probing the captured container IP
# avoids mistaking that expected DNS removal for a database outage.
DB_PROBE_IP="$("${COMPOSE[@]}" exec -T app node -e "
  require('node:dns').lookup('db',{family:4},(error,address)=>{
    if(error){console.error(error.code||error.message);process.exit(1)}
    console.log(address)
  })
" | tr -d '\r')"
[[ "$DB_PROBE_IP" =~ ^[0-9]+(\.[0-9]+){3}$ ]] || { echo "could not resolve database IPv4 before outage: $DB_PROBE_IP" >&2; exit 1; }
"${COMPOSE[@]}" stop db >/dev/null
# Refusal or bounded timeout proves the captured database endpoint is down;
# successful TCP connect is a hard failure.
if ! "${COMPOSE[@]}" exec -e DB_PROBE_IP="$DB_PROBE_IP" -T app node -e "
  const net=require('node:net');
  const socket=net.createConnection({host:process.env.DB_PROBE_IP,port:5432});
  let settled=false;
  const finish=(code,message)=>{
    if(settled) return;
    settled=true;
    console.log(message);
    socket.destroy();
    process.exit(code);
  };
  socket.setTimeout(3000);
  socket.once('connect',()=>finish(1,'DB_UNEXPECTEDLY_REACHABLE'));
  socket.once('timeout',()=>finish(0,'DB_UNAVAILABLE=TIMEOUT'));
  socket.once('error',error=>{
    const unavailable=['ECONNREFUSED','EHOSTUNREACH','ENETUNREACH','ETIMEDOUT'];
    if(unavailable.includes(error.code)) finish(0,'DB_UNAVAILABLE='+error.code);
    else finish(2,'DB_PROBE_ERROR='+(error.code||error.message));
  });
" ; then
  echo "database remained reachable or the outage probe errored" >&2
  exit 1
fi
"${COMPOSE[@]}" up -d db >/dev/null
db_recovered=0
for _ in $(seq 1 60); do
  if "${COMPOSE[@]}" exec -T db pg_isready -U postgres -d "$DB" >/dev/null 2>&1; then db_recovered=1; break; fi
  sleep 2
done
[ "$db_recovered" = "1" ] || { echo "database did not recover after injected outage" >&2; exit 1; }
FAULT_DATA="$( "${COMPOSE[@]}" exec -T db psql -U postgres -d "$DB" -Atqc "SELECT count(*) FROM public.local_acceptance_probe WHERE id=6 AND marker='survives-db-recreate';" )"
[ "$FAULT_DATA" = "1" ] || { echo "database integrity marker missing after outage recovery" >&2; exit 1; }
echo "[acceptance] item 89: isolated app network disconnect and recovery"
APP_CID="$("${COMPOSE[@]}" ps -q app)"
APP_NETWORK="$(docker inspect "$APP_CID" --format '{{range $name, $_ := .NetworkSettings.Networks}}{{$name}}{{end}}')"
[ -n "$APP_CID" ] && [ -n "$APP_NETWORK" ] || { echo "app container/network identity unavailable" >&2; exit 1; }
docker network disconnect "$APP_NETWORK" "$APP_CID"
NETWORK_PROBE="$(docker exec -e DB_PROBE_IP="$DB_PROBE_IP" "$APP_CID" node -e "
  const net=require('node:net');
  const socket=net.createConnection({host:process.env.DB_PROBE_IP,port:5432});
  let settled=false;
  const finish=message=>{if(settled)return;settled=true;console.log(message);socket.destroy();process.exit(0)};
  socket.setTimeout(2500);
  socket.once('connect',()=>finish('NETWORK_OUTAGE_NOT_OBSERVED'));
  socket.once('error',error=>finish('NETWORK_FAILURE='+String(error.code||'SOCKET_ERROR')));
  socket.once('timeout',()=>finish('NETWORK_FAILURE=ETIMEDOUT'));
")"
case "$NETWORK_PROBE" in
  NETWORK_FAILURE=*)
    echo "[acceptance] observed isolated network failure: $NETWORK_PROBE"
    ;;
  NETWORK_OUTAGE_NOT_OBSERVED)
    docker network connect --alias app "$APP_NETWORK" "$APP_CID"
    echo "app retained database connectivity during network disconnect" >&2
    exit 1
    ;;
  *)
    docker network connect --alias app "$APP_NETWORK" "$APP_CID"
    echo "network probe did not return an expected result: $NETWORK_PROBE" >&2
    exit 1
    ;;
esac
docker network connect --alias app "$APP_NETWORK" "$APP_CID"

# Re-read both endpoints after reconnect. The DB container was force-recreated
# earlier in this acceptance run, so using an IP captured before that lifecycle
# boundary can produce a false recovery failure even when the current endpoint is
# healthy. Also assert that app and db are attached to the same Compose network.
DB_CID_AFTER_RECONNECT="$("${COMPOSE[@]}" ps -q db)"
[ -n "$DB_CID_AFTER_RECONNECT" ] || { echo "database container is missing after network reconnect" >&2; exit 1; }
DB_NETWORK_AFTER_RECONNECT="$(docker inspect "$DB_CID_AFTER_RECONNECT" --format '{{range $name, $_ := .NetworkSettings.Networks}}{{$name}}{{end}}')"
DB_RECONNECTED_IP="$(docker inspect "$DB_CID_AFTER_RECONNECT" --format '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}')"
APP_NETWORK_AFTER_RECONNECT="$(docker inspect "$APP_CID" --format '{{range $name, $net := .NetworkSettings.Networks}}{{$name}}={{$net.IPAddress}} {{end}}')"
echo "[acceptance] app network after reconnect: $APP_NETWORK_AFTER_RECONNECT"
echo "[acceptance] database network/IP after reconnect: $DB_NETWORK_AFTER_RECONNECT / $DB_RECONNECTED_IP"
[ "$DB_NETWORK_AFTER_RECONNECT" = "$APP_NETWORK" ] || {
  echo "app and database are no longer attached to the same network" >&2
  exit 1
}
[[ "$DB_RECONNECTED_IP" =~ ^[0-9]+(\.[0-9]+){3}$ ]] || {
  echo "database has no valid IPv4 address after network reconnect: $DB_RECONNECTED_IP" >&2
  exit 1
}

network_recovered=0
last_network_probe="not-run"
for _attempt in $(seq 1 30); do
  if last_network_probe="$(docker exec -e DB_PROBE_IP="$DB_RECONNECTED_IP" "$APP_CID" node -e "
    const net=require('node:net');
    const socket=net.createConnection({host:process.env.DB_PROBE_IP,port:5432});
    let settled=false;
    const finish=(code,message)=>{if(settled)return;settled=true;console.log(message);socket.destroy();process.exit(code)};
    socket.setTimeout(1500);
    socket.once('connect',()=>finish(0,'NETWORK_RECOVERY=CONNECTED'));
    socket.once('error',error=>finish(1,'NETWORK_RECOVERY_FAILURE='+(error.code||error.message)));
    socket.once('timeout',()=>finish(1,'NETWORK_RECOVERY_FAILURE=ETIMEDOUT'));
  " 2>&1)"; then
    network_recovered=1
    echo "[acceptance] $last_network_probe"
    break
  fi
  sleep 2
done
[ "$network_recovered" = "1" ] || {
  echo "app network did not recover after reconnect; last probe: $last_network_probe" >&2
  exit 1
}
FAULT_DATA="$( "${COMPOSE[@]}" exec -T db psql -U postgres -d "$DB" -Atqc "SELECT count(*) FROM public.local_acceptance_probe WHERE id=6 AND marker='survives-db-recreate';" )"
[ "$FAULT_DATA" = "1" ] || { echo "database marker missing after network recovery" >&2; exit 1; }
echo "[acceptance] item 89: app network interruption recovered and database marker remained intact"

echo "[acceptance] item 89: ENOSPC, DNS, network and DB-down injections recovered with data intact"

# --- Item 91: bounded resource pressure in an isolated throwaway container ---
# Verify cgroup-enforced CPU/memory/PID limits and exercise bounded CPU,
# memory and tmpfs writes. This is a disposable CI measurement, not a buyer
# workload or production SLO certification; buyer percentiles and production limits remain open.
echo "[acceptance] item 91: isolated cgroup resource limits"
APP_IMAGE="$(docker compose images -q app | head -n 1)"
[ -n "$APP_IMAGE" ] || { echo "app image is unavailable for resource acceptance" >&2; exit 1; }
docker run --rm --network none --cpus=0.50 --memory=192m --memory-swap=192m --pids-limit=48 --tmpfs /pressure:size=8m "$APP_IMAGE" node -e "
const fs=require('node:fs');
const read=p=>fs.readFileSync(p,'utf8').trim();
const cpu=read('/sys/fs/cgroup/cpu.max').split(/\s+/);
const mem=Number(read('/sys/fs/cgroup/memory.max'));
const pids=Number(read('/sys/fs/cgroup/pids.max'));
if(cpu[0]==='max' || Number(cpu[0])/Number(cpu[1])>0.51) throw Error('CPU_LIMIT_NOT_ENFORCED:'+cpu.join('/'));
if(!Number.isFinite(mem) || mem>201326592) throw Error('MEMORY_LIMIT_NOT_ENFORCED:'+mem);
if(!Number.isFinite(pids) || pids>48) throw Error('PIDS_LIMIT_NOT_ENFORCED:'+pids);
const start=process.hrtime.bigint();
let n=0; for(let i=0;i<2e7;i++) n=(n+i)>>>0;
const cpuMs=Number(process.hrtime.bigint()-start)/1e6;
const buf=Buffer.alloc(4*1024*1024,0x5a);
fs.writeFileSync('/pressure/probe.bin',buf);
const stat=fs.statSync('/pressure/probe.bin');
if(stat.size!==buf.length || n===-1) throw Error('RESOURCE_PROBE_INVALID');
console.log(JSON.stringify({cpuQuota:cpu.join('/'),memoryLimitBytes:mem,pidsLimit:pids,cpuProbeMs:Math.round(cpuMs),memoryProbeBytes:buf.length,tmpfsProbeBytes:stat.size}));
"
echo "[acceptance] item 91: bounded PostgreSQL connection exhaustion and recovery"
docker compose --env-file .env.self-hosted -f docker-compose.self-hosted.yml exec -T app node -e "
const {Client}=require('pg');
(async()=>{
  const config={connectionString:process.env.OPSC_DATABASE_URL,connectionTimeoutMillis:8000};
  const probe=new Client(config);
  await probe.connect();
  const result=await probe.query('SHOW max_connections');
  const maximum=Number(result.rows[0].max_connections);
  await probe.end();
  if(!Number.isInteger(maximum)||maximum<10||maximum>240) throw new Error('UNSUPPORTED_MAX_CONNECTIONS='+maximum);
  const clients=Array.from({length:maximum+20},()=>new Client(config));
  const connected=[];
  const rejected=[];
  const unexpected=[];
  await Promise.all(clients.map(async client=>{
    try { await client.connect(); connected.push(client); }
    catch(error) {
      if(error.code==='53300') rejected.push(error.code);
      else unexpected.push(error.code||error.message);
    }
  }));
  await Promise.allSettled(clients.map(client=>client.end()));
  if(rejected.length<1) throw new Error('CONNECTION_LIMIT_NOT_ENFORCED: max='+maximum+' accepted='+connected.length);
  if(unexpected.length) throw new Error('UNEXPECTED_CONNECTION_ERRORS='+unexpected.slice(0,5).join(','));
  const recovery=new Client(config);
  await recovery.connect();
  await recovery.query('SELECT 1');
  await recovery.end();
  console.log(JSON.stringify({maxConnections:maximum,acceptedBeforeLimit:connected.length,rejectedAtLimit:rejected.length,recovery:'PASS'}));
})().catch(error=>{console.error('CONNECTION_LIMIT_ACCEPTANCE_FAILED',error.code||error.message);process.exit(1)});
"
echo "[acceptance] item 91: PostgreSQL connection cap enforced and recovered"

# --- Item 80: prove the restored application can complete a real business transaction ---
# Bootstrap only this disposable acceptance database after restore, then exercise
# customer/work-order creation through the authenticated HTTP API as the runtime role.
# The preceding item-89 fault drill deliberately terminated PostgreSQL. Recreate
# the disposable app after database recovery so no pre-fault pooled client or
# request session can leak into the independent post-restore authentication test.
echo "[acceptance] restart disposable app after PostgreSQL fault recovery"
"${COMPOSE[@]}" up -d --no-deps --force-recreate app >/dev/null
app_restarted_healthy=0
for attempt in $(seq 1 30); do
  if "${COMPOSE[@]}" exec -T app node -e "require('node:http').get('http://127.0.0.1:3000/api/health',r=>process.exit(r.statusCode===200?0:1)).on('error',()=>process.exit(1))" >/dev/null 2>&1; then
    app_restarted_healthy=1
    break
  fi
  sleep 2
done
[ "$app_restarted_healthy" -eq 1 ] || { echo "POST_RESTORE_APP_RESTART_FAILED" >&2; "${COMPOSE[@]}" logs --no-color --tail=120 app >&2 || true; exit 1; }
echo "[acceptance] post-fault app restart and health gate passed"

echo "[acceptance] item 80: post-restore authenticated business transaction"
USERS_BEFORE="$(${COMPOSE[@]} exec -T db psql -U postgres -d "$DB" -Atqc "SELECT count(*) FROM public.users;")"
[ "$USERS_BEFORE" = "0" ] || { echo "business acceptance requires a virgin restored identity store (users=$USERS_BEFORE)" >&2; exit 1; }
BOOTSTRAP_DB_PASSWORD="$(openssl rand -hex 24)"
BOOTSTRAP_OWNER_PASSWORD="$(openssl rand -hex 24)"
BOOTSTRAP_OWNER_EMAIL="restore-acceptance-${GITHUB_RUN_ID:-local}@example.invalid"
BOOTSTRAP_ORG_NAME="OpsCore Restore Acceptance ${GITHUB_RUN_ID:-local}"
# This LOGIN grant exists only inside the disposable CI database. The role remains
# non-superuser and BYPASSRLS, as required by the strict bootstrap policy.
"${COMPOSE[@]}" exec -T db psql -U postgres -d postgres -v ON_ERROR_STOP=1 -v bootstrap_password="$BOOTSTRAP_DB_PASSWORD" <<'SQL'
ALTER ROLE neondb_owner WITH LOGIN PASSWORD :'bootstrap_password';
SQL
BOOTSTRAP_URL="postgresql://neondb_owner:$BOOTSTRAP_DB_PASSWORD@db:5432/$DB?sslmode=verify-full&sslrootcert=/run/secrets/postgres-ca.crt"
"${COMPOSE[@]}" exec -T \
  -e NODE_ENV=development \
  -e OPSC_BOOTSTRAP_DATABASE_URL="$BOOTSTRAP_URL" \
  -e OPSC_BOOTSTRAP_ORG_NAME="$BOOTSTRAP_ORG_NAME" \
  -e OPSC_BOOTSTRAP_CEO_EMAIL="$BOOTSTRAP_OWNER_EMAIL" \
  -e OPSC_BOOTSTRAP_CEO_PASSWORD="$BOOTSTRAP_OWNER_PASSWORD" \
  app node scripts/bootstrap.js >/dev/null
"${COMPOSE[@]}" exec -T db psql -U postgres -d postgres -v ON_ERROR_STOP=1 -c 'ALTER ROLE neondb_owner WITH NOLOGIN;' >/dev/null
# Safe identity diagnostics: no password or hash material is emitted.
"${COMPOSE[@]}" exec -T db psql -U postgres -d "$DB" -v ON_ERROR_STOP=1 -v owner_email="$BOOTSTRAP_OWNER_EMAIL" <<'SQL'
SELECT 'RESTORE_IDENTITY_ROWS=' || count(*) FROM public.users WHERE email = :'owner_email' AND status = 'active';
SELECT 'RESTORE_LOGIN_CANDIDATE=' || coalesce((SELECT status || ':' || email FROM public.opscore_resolve_login_candidate(:'owner_email')), 'NONE');
SELECT 'RESTORE_MEMBERSHIP_ROWS=' || count(*) FROM public.memberships WHERE user_id = (SELECT id FROM public.users WHERE email = :'owner_email');
SQL
"${COMPOSE[@]}" exec -T \
  -e OPSC_ACCEPTANCE_OWNER_EMAIL="$BOOTSTRAP_OWNER_EMAIL" \
  -e OPSC_ACCEPTANCE_OWNER_PASSWORD="$BOOTSTRAP_OWNER_PASSWORD" \
  app node -e "
(async()=>{
  const base='http://127.0.0.1:3000';
  const login=await fetch(base+'/api/v1/auth/login',{
    method:'POST',
    headers:{'content-type':'application/json',origin:base},
    body:JSON.stringify({email:process.env.OPSC_ACCEPTANCE_OWNER_EMAIL,password:process.env.OPSC_ACCEPTANCE_OWNER_PASSWORD})
  });
  const loginData=await login.json().catch(()=>({}));
  if(!login.ok) throw new Error('POST_RESTORE_LOGIN_FAILED:'+login.status+':'+JSON.stringify(loginData));
  const cookie=String(login.headers.get('set-cookie')||'').split(';')[0];
  if(!cookie.startsWith('__Host-opscore_session=')) throw new Error('POST_RESTORE_SESSION_COOKIE_MISSING');
  async function request(path,body){
    const response=await fetch(base+path,{
      method:'POST',
      headers:{'content-type':'application/json',cookie,origin:base},
      body:JSON.stringify(body)
    });
    const data=await response.json().catch(()=>({}));
    if(!response.ok) throw new Error('POST_RESTORE_API_FAILED:'+path+':'+response.status+':'+JSON.stringify(data));
    return data;
  }
  const stamp=Date.now();
  const customer=await request('/api/v1/customers',{
    name:'Restore Acceptance Customer '+stamp,
    email:'restore-'+stamp+'@example.invalid'
  });
  if(!customer.id) throw new Error('POST_RESTORE_CUSTOMER_ID_MISSING');
  const workOrder=await request('/api/v1/work-orders',{
    title:'Post-restore business transaction '+stamp,
    customerId:customer.id,
    description:'Created through authenticated OpsCore HTTP API after paired database and attachment restore.'
  });
  if(!workOrder.id) throw new Error('POST_RESTORE_WORK_ORDER_ID_MISSING');
  const read=await fetch(base+'/api/v1/work-orders/'+encodeURIComponent(workOrder.id),{
    headers:{cookie,accept:'application/json'}
  });
  const verified=await read.json().catch(()=>({}));
  if(!read.ok || verified.id!==workOrder.id) throw new Error('POST_RESTORE_WORK_ORDER_READBACK_FAILED:'+read.status);
  console.log('BUSINESS_RESTORE_ACCEPTANCE_PASS='+JSON.stringify({customerId:customer.id,workOrderId:workOrder.id,readback:true}));
})().catch(error=>{console.error(error.stack||error);process.exit(1)});
" || {
  echo "[acceptance] authenticated post-restore business transaction failed; safe app diagnostics:" >&2
  "${COMPOSE[@]}" logs --no-color --tail=200 app 2>&1 | grep -A 3 -E 'auth\.login\.failed|auth\.login\.rate_limit_failed|auth\.login\.provider_gate_failed|http\.request\.failed|postgres_tenant_session_bind_failed|SIGNED_SESSION_PRINCIPAL_REQUIRED|DATABASE_SECURITY_CONTEXT_FAILED|PG_SYNC_|BOOTSTRAP_' | tail -n 60 >&2 || true
  exit 1
}
RESTORED_ATTACHMENT="$(${COMPOSE[@]} exec -T app sh -c 'cat /var/lib/opscore/files/.opscore/active/local-acceptance-attachment.txt' | tr -d '\r')"
[ "$RESTORED_ATTACHMENT" = "sentinel-before-recreate" ] || { echo "attachment changed during post-restore business transaction" >&2; exit 1; }
echo "[acceptance] item 80: restored attachment remained readable and authenticated customer/work-order transaction passed"

echo "[acceptance] PASS: real Compose install, health, pg_dump verification, staged restore, retained rollback DB, and data recovery"
