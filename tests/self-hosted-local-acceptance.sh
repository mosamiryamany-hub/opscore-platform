#!/usr/bin/env bash
# Disposable, real Docker acceptance test for the self-hosted runtime.
# It copies the checkout to a temp directory and uses an isolated Compose project,
# so it never touches the operator's working tree or existing Compose volumes.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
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
# are created under TMP, never in the checked-out repository.
tar -C "$ROOT" --exclude=.git -cf - . | tar -C "$TMP" -xf -

cd "$TMP"
# Preconfigure the disposable test target with the migration runner's explicit
# self-hosted opt-in. Secrets are generated only inside this temporary copy.
cd backend
cp ../docs/self-hosted/env.self-hosted.example .env.self-hosted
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
chmod 600 .env.self-hosted
cd "$TMP"

echo "[acceptance] B1-B3 install + health gate"
if ! ./install.sh; then
  echo "[acceptance] installer failed; service diagnostics:" >&2
  (cd backend && docker compose --env-file .env.self-hosted -f docker-compose.self-hosted.yml logs --no-color --tail=200 migrate db app caddy) || true
  exit 1
fi

cd "$TMP/backend"
COMPOSE=(docker compose --env-file .env.self-hosted -f docker-compose.self-hosted.yml)
DB="$(sed -n 's/^POSTGRES_DB=//p' .env.self-hosted | tail -n 1)"
DB="${DB:-opscore}"

echo "[acceptance] PostgreSQL host port is loopback-only"
DB_BINDING="$("${COMPOSE[@]}" port db 5432)"
case "$DB_BINDING" in
  127.0.0.1:*) echo "[acceptance] PASS: PostgreSQL is published only on loopback ($DB_BINDING)" ;;
  *) echo "PostgreSQL port is not loopback-only: $DB_BINDING" >&2; exit 1 ;;
esac

echo "[acceptance] create pre-backup sentinel"
"${COMPOSE[@]}" exec -T db psql -U postgres -d "$DB" -v ON_ERROR_STOP=1 -c \
  "CREATE TABLE public.local_acceptance_probe (id integer PRIMARY KEY, marker text NOT NULL); INSERT INTO public.local_acceptance_probe VALUES (1, 'before-backup');" >/dev/null

echo "[acceptance] create and verify backup"
./../install.sh --backup
BACKUP="$(find backups -maxdepth 1 -type f -name 'opscore-*.dump' -print | sort | tail -n 1)"
[ -n "$BACKUP" ] && [ -s "$BACKUP" ] || { echo "backup artifact missing/empty" >&2; exit 1; }

echo "[acceptance] mutate DB after backup"
"${COMPOSE[@]}" exec -T db psql -U postgres -d "$DB" -v ON_ERROR_STOP=1 -c \
  "INSERT INTO public.local_acceptance_probe VALUES (2, 'after-backup');" >/dev/null


echo "[acceptance] reject missing attachment archive before database mutation"
FILES_ARCHIVE="$(find backups -maxdepth 1 -type f -name 'opscore-files-*.tar.gz' -print | sort | tail -n 1)"
MISSING_ARCHIVE="${FILES_ARCHIVE}.held"
mv "$FILES_ARCHIVE" "$MISSING_ARCHIVE"
if ./../install.sh --restore "$BACKUP" --yes >/dev/null 2>&1; then
  echo "restore accepted a missing attachment archive" >&2; exit 1
fi
UNCHANGED="$(${COMPOSE[@]} exec -T db psql -U postgres -d "$DB" -Atqc "SELECT count(*) FROM public.local_acceptance_probe WHERE id=2;")"
[ "$UNCHANGED" = "1" ] || { echo "missing-archive preflight mutated database (id2=$UNCHANGED)" >&2; exit 1; }
mv "$MISSING_ARCHIVE" "$FILES_ARCHIVE"

echo "[acceptance] reject corrupt attachment archive before database mutation"
cp "$FILES_ARCHIVE" "${FILES_ARCHIVE}.valid"
printf 'not-a-gzip-tar' > "$FILES_ARCHIVE"
if ./../install.sh --restore "$BACKUP" --yes >/dev/null 2>&1; then
  echo "restore accepted a corrupt attachment archive" >&2; exit 1
fi
UNCHANGED="$(${COMPOSE[@]} exec -T db psql -U postgres -d "$DB" -Atqc "SELECT count(*) FROM public.local_acceptance_probe WHERE id=2;")"
[ "$UNCHANGED" = "1" ] || { echo "corrupt-archive preflight mutated database (id2=$UNCHANGED)" >&2; exit 1; }
cp "${FILES_ARCHIVE}.valid" "$FILES_ARCHIVE"

echo "[acceptance] reject path-traversal attachment archive before database mutation"
mkdir -p "$TMP/unsafe-files"
printf 'unsafe' > "$TMP/unsafe-files/payload"
tar -czf "$FILES_ARCHIVE" --transform='s#payload#files/../../escape#' -C "$TMP/unsafe-files" payload
if ./../install.sh --restore "$BACKUP" --yes >/dev/null 2>&1; then
  echo "restore accepted an unsafe attachment archive" >&2; exit 1
fi
UNCHANGED="$(${COMPOSE[@]} exec -T db psql -U postgres -d "$DB" -Atqc "SELECT count(*) FROM public.local_acceptance_probe WHERE id=2;")"
[ "$UNCHANGED" = "1" ] || { echo "unsafe-archive preflight mutated database (id2=$UNCHANGED)" >&2; exit 1; }
cp "${FILES_ARCHIVE}.valid" "$FILES_ARCHIVE"
rm -f "${FILES_ARCHIVE}.valid"

GOOD_FILES_ARCHIVE="$FILES_ARCHIVE.good"
cp "$FILES_ARCHIVE" "$GOOD_FILES_ARCHIVE"
"${COMPOSE[@]}" exec -T app sh -c 'mkdir -p /var/lib/opscore/files && printf "live-before-failed-restore" > /var/lib/opscore/files/restore-rollback-probe.txt'

echo "[acceptance] reject symlink attachment archive"
mkdir -p "$TMP/link-files"
ln -s /etc/passwd "$TMP/link-files/escape-link"
tar -czf "$FILES_ARCHIVE" -C "$TMP/link-files" --transform='s#escape-link#files/escape-link#' escape-link
if ./../install.sh --restore "$BACKUP" --yes >/dev/null 2>&1; then
  echo "restore accepted a symlink attachment entry" >&2; exit 1
fi
cp "$GOOD_FILES_ARCHIVE" "$FILES_ARCHIVE"

echo "[acceptance] reject hardlink attachment archive"
mkdir -p "$TMP/hardlink-files"
printf 'hardlink-target' > "$TMP/hardlink-files/target"
ln "$TMP/hardlink-files/target" "$TMP/hardlink-files/hardlink"
tar -czf "$FILES_ARCHIVE" -C "$TMP/hardlink-files" --transform='s#^target$#files/target#' --transform='s#^hardlink$#files/hardlink#' target hardlink
if ./../install.sh --restore "$BACKUP" --yes >/dev/null 2>&1; then
  echo "restore accepted a hardlink attachment entry" >&2; exit 1
fi
cp "$GOOD_FILES_ARCHIVE" "$FILES_ARCHIVE"

echo "[acceptance] reject special-file attachment archive"
mkdir -p "$TMP/special-files"
mkfifo "$TMP/special-files/pipe"
tar -czf "$FILES_ARCHIVE" -C "$TMP/special-files" --transform='s#pipe#files/pipe#' pipe
if ./../install.sh --restore "$BACKUP" --yes >/dev/null 2>&1; then
  echo "restore accepted a FIFO attachment entry" >&2; exit 1
fi
cp "$GOOD_FILES_ARCHIVE" "$FILES_ARCHIVE"

echo "[acceptance] reject extraction-conflict archive before live mutation"
mkdir -p "$TMP/conflict-files"
printf 'parent-file' > "$TMP/conflict-files/payload"
printf 'child-file' > "$TMP/conflict-files/payload2"
tar -czf "$FILES_ARCHIVE" -C "$TMP/conflict-files" --transform='s#^payload$#files/conflict#' --transform='s#^payload2$#files/conflict/child#' payload payload2
if ./../install.sh --restore "$BACKUP" --yes >/dev/null 2>&1; then
  echo "restore accepted an attachment archive that cannot be safely extracted" >&2; exit 1
fi
UNCHANGED="$(${COMPOSE[@]} exec -T db psql -U postgres -d "$DB" -Atqc "SELECT count(*) FROM public.local_acceptance_probe WHERE id=2;")"
[ "$UNCHANGED" = "1" ] || { echo "staging extraction failure mutated database (id2=$UNCHANGED)" >&2; exit 1; }
LIVE_AFTER="$("${COMPOSE[@]}" exec -T app sh -c 'cat /var/lib/opscore/files/restore-rollback-probe.txt' | tr -d '\r')"
[ "$LIVE_AFTER" = "live-before-failed-restore" ] || { echo "staging extraction failure changed live attachments (got: $LIVE_AFTER)" >&2; exit 1; }
cp "$GOOD_FILES_ARCHIVE" "$FILES_ARCHIVE"
rm -f "$GOOD_FILES_ARCHIVE"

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

echo "[acceptance] force post-swap health gate failure and prove coordinated rollback"
mkdir -p "$TMP/fail-health-bin"
cat > "$TMP/fail-health-bin/curl" <<'SH'
#!/bin/sh
exit 22
SH
cat > "$TMP/fail-health-bin/sleep" <<'SH'
#!/bin/sh
exit 0
SH
chmod 700 "$TMP/fail-health-bin/curl" "$TMP/fail-health-bin/sleep"
"${COMPOSE[@]}" exec -T app sh -c 'printf "health-before-backup" > /var/lib/opscore/files/health-rollback-probe.txt'
"${COMPOSE[@]}" exec -T db psql -U postgres -d "$DB" -v ON_ERROR_STOP=1 -c "INSERT INTO public.local_acceptance_probe VALUES (3, 'health-before-backup');" >/dev/null
./../install.sh --backup
HEALTH_BACKUP="$(find backups -maxdepth 1 -type f -name 'opscore-*.dump' -print | sort | tail -n 1)"
[ -n "$HEALTH_BACKUP" ] && [ -s "$HEALTH_BACKUP" ] || { echo "health rollback backup missing" >&2; exit 1; }
"${COMPOSE[@]}" exec -T db psql -U postgres -d "$DB" -v ON_ERROR_STOP=1 -c "INSERT INTO public.local_acceptance_probe VALUES (4, 'health-after-backup');" >/dev/null
"${COMPOSE[@]}" exec -T app sh -c 'printf "health-after-backup" > /var/lib/opscore/files/health-rollback-probe.txt'
if PATH="$TMP/fail-health-bin:$PATH" ./../install.sh --restore "$HEALTH_BACKUP" --yes >/dev/null 2>&1; then
  echo "restore unexpectedly passed the forced health gate failure" >&2; exit 1
fi
HEALTH_ROLLBACK_DB="$("${COMPOSE[@]}" exec -T db psql -U postgres -d "$DB" -Atqc "SELECT count(*) FROM public.local_acceptance_probe WHERE id=4 AND marker='health-after-backup';")"
[ "$HEALTH_ROLLBACK_DB" = "1" ] || { echo "health-gate rollback did not restore previous database (id4=$HEALTH_ROLLBACK_DB)" >&2; exit 1; }
HEALTH_ROLLBACK_FILE="$("${COMPOSE[@]}" exec -T app sh -c 'cat /var/lib/opscore/files/health-rollback-probe.txt' | tr -d '\r')"
[ "$HEALTH_ROLLBACK_FILE" = "health-after-backup" ] || { echo "health-gate rollback did not restore previous attachments (got: $HEALTH_ROLLBACK_FILE)" >&2; exit 1; }

echo "[acceptance] force second DB rename failure and prove DB rollback"
REAL_DOCKER="$(command -v docker)"
mkdir -p "$TMP/fail-db-swap-bin"
cat > "$TMP/fail-db-swap-bin/docker" <<'SH'
#!/bin/sh
if [ -n "$OPSC_FAIL_TARGET_DB" ] &&
   printf '%s' "$*" | grep -Fq "RENAME TO \"$OPSC_FAIL_TARGET_DB\";" &&
   [ ! -e "$OPSC_FAIL_MARKER" ]; then
  : > "$OPSC_FAIL_MARKER"
  exit 86
fi
exec "$OPSC_REAL_DOCKER" "$@"
SH
chmod 700 "$TMP/fail-db-swap-bin/docker"
if PATH="$TMP/fail-db-swap-bin:$PATH" OPSC_REAL_DOCKER="$REAL_DOCKER" OPSC_FAIL_TARGET_DB="$DB" OPSC_FAIL_MARKER="$TMP/db-swap-failed.once" ./../install.sh --restore "$HEALTH_BACKUP" --yes >/dev/null 2>&1; then
  echo "restore unexpectedly passed the forced second database rename failure" >&2; exit 1
fi
DB_SWAP_ROLLBACK_COUNT="$("${COMPOSE[@]}" exec -T db psql -U postgres -d "$DB" -Atqc "SELECT count(*) FROM public.local_acceptance_probe WHERE id=4 AND marker='health-after-backup';")"
[ "$DB_SWAP_ROLLBACK_COUNT" = "1" ] || { echo "database swap failure did not restore previous database (id4=$DB_SWAP_ROLLBACK_COUNT)" >&2; exit 1; }
DB_SWAP_ROLLBACK_FILE="$("${COMPOSE[@]}" exec -T app sh -c 'cat /var/lib/opscore/files/health-rollback-probe.txt' | tr -d '\r')"
[ "$DB_SWAP_ROLLBACK_FILE" = "health-after-backup" ] || { echo "database swap failure changed live attachments (got: $DB_SWAP_ROLLBACK_FILE)" >&2; exit 1; }

# --- Attachment durability: the file root must survive container recreation ---
# The app container is disposable; a filesystem write inside the container layer is
# lost on replace, so this proves the named volume plus the file component of the
# backup actually protect stored attachments.
echo "[acceptance] attachment volume: write sentinel outside the container layer"
COMPOSE=(docker compose --env-file .env.self-hosted -f docker-compose.self-hosted.yml)
"${COMPOSE[@]}" exec -T app sh -c 'mkdir -p /var/lib/opscore/files && printf "sentinel-before-recreate" > /var/lib/opscore/files/local-acceptance-attachment.txt'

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
SURVIVOR="$("${COMPOSE[@]}" exec -T app sh -c 'cat /var/lib/opscore/files/local-acceptance-attachment.txt' | tr -d '\r')"
[ "$SURVIVOR" = "sentinel-before-recreate" ] || { echo "attachment did not survive app container recreation (got: $SURVIVOR)" >&2; exit 1; }

echo "[acceptance] database volume: recreate PostgreSQL container without deleting its volume"
"${COMPOSE[@]}" up -d --force-recreate --no-deps db >/dev/null
db_recreated_ready=0
for _attempt in $(seq 1 60); do
  if "${COMPOSE[@]}" exec -T db pg_isready -U postgres -d "$DB" >/dev/null 2>&1; then
    db_recreated_ready=1; break
  fi
  sleep 2
done
[ "$db_recreated_ready" = "1" ] || { echo "recreated PostgreSQL container never became ready" >&2; exit 1; }

echo "[acceptance] restart app against recreated PostgreSQL"
"${COMPOSE[@]}" up -d --force-recreate --no-deps app >/dev/null
app_after_db_recreate_healthy=0
for _attempt in $(seq 1 60); do
  if "${COMPOSE[@]}" exec -T app node -e "require('node:http').get('http://127.0.0.1:3000/api/health',r=>process.exit(r.statusCode===200?0:1)).on('error',()=>process.exit(1))" >/dev/null 2>&1; then
    app_after_db_recreate_healthy=1; break
  fi
  sleep 2
done
[ "$app_after_db_recreate_healthy" = "1" ] || { echo "app did not recover health after PostgreSQL container recreation" >&2; exit 1; }
DB_SURVIVOR="$("${COMPOSE[@]}" exec -T db psql -U postgres -d "$DB" -Atqc "SELECT count(*) FROM public.local_acceptance_probe WHERE id=1 AND marker='before-backup';")"
[ "$DB_SURVIVOR" = "1" ] || { echo "database data did not survive PostgreSQL container recreation (count=$DB_SURVIVOR)" >&2; exit 1; }
FILE_AFTER_DB_RECREATE="$("${COMPOSE[@]}" exec -T app sh -c 'cat /var/lib/opscore/files/local-acceptance-attachment.txt' | tr -d '\r')"
[ "$FILE_AFTER_DB_RECREATE" = "sentinel-before-recreate" ] || { echo "attachment volume did not survive PostgreSQL and app container recreation" >&2; exit 1; }

echo "[acceptance] PASS: PostgreSQL named-volume data and app attachment volume survived container recreation"

echo "[acceptance] attachment volume: file component is included in backup and restored"
./../install.sh --backup
FILES_ARCHIVE="$(find backups -maxdepth 1 -type f -name 'opscore-files-*.tar.gz' -print | sort | tail -n 1)"
[ -n "$FILES_ARCHIVE" ] && [ -s "$FILES_ARCHIVE" ] || { echo "attachment archive missing/empty" >&2; exit 1; }
if tar -tzf "$FILES_ARCHIVE" | grep -Eq '^files/\\.opscore-restore-(stage|previous)-'; then
  echo "backup archive recursively included internal restore staging/rollback directories" >&2; exit 1
fi
tar -xzOf "$FILES_ARCHIVE" files/local-acceptance-attachment.txt | grep -q 'sentinel-before-recreate' \
  || { echo "attachment archive does not contain the stored attachment" >&2; exit 1; }
"${COMPOSE[@]}" exec -T app sh -c 'printf "mutated-after-backup" > /var/lib/opscore/files/local-acceptance-attachment.txt'
FILES_DUMP="$(find backups -maxdepth 1 -type f -name 'opscore-*.dump' -print | sort | tail -n 1)"
./../install.sh --restore "$FILES_DUMP" --yes
RESTORED="$("${COMPOSE[@]}" exec -T app sh -c 'cat /var/lib/opscore/files/local-acceptance-attachment.txt' | tr -d '\r')"
[ "$RESTORED" = "sentinel-before-recreate" ] || { echo "attachment was not restored from the backup file component (got: $RESTORED)" >&2; exit 1; }

echo "[acceptance] PASS: real Compose install, health, pg_dump verification, staged restore, retained rollback DB, and data recovery"
