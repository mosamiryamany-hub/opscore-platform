#!/usr/bin/env bash
# Items 54, 57, 58, 66: empty-database archive, temporary-file custody,
# permission contract, and previous-snapshot retention under a failed run.
set -uo pipefail
SCRIPTDIR=$(cd "$(dirname "$0")" && pwd); cd "$SCRIPTDIR"; . ./00-env.sh
REPO=$(cd ../../../../.. && pwd); OUT=$SCRIPTDIR/../raw/filesystem; mkdir -p "$OUT"
PSQL_SRC="psql $PGSRC -v ON_ERROR_STOP=1 -q"
SOCK="-h /home/user/lab/pg/sock"

echo "## item 54: empty database archive" > "$OUT/item54.txt"
$PSQL_SRC -c "DROP DATABASE IF EXISTS empty_lab;" >/dev/null 2>&1
$PSQL_SRC -c "CREATE DATABASE empty_lab;" >/dev/null 2>&1
( cd "$REPO/backend" && OPSC_BACKUP_DATABASE_URL="${PGSRC/opscore_http_acceptance/empty_lab}" \
  node scripts/backup-postgres-encrypted.js ) > "$OUT/item54-backup.json" 2> "$OUT/item54-backup.stderr"
ART=$(python3 -c "import json;print(json.load(open('$OUT/item54-backup.json'))['file'])" 2>/dev/null)
node "$SCRIPTDIR/decrypt.js" "$OPSC_BACKUP_DIR/$ART" "$OUT/item54.dump" > "$OUT/item54-decrypt.json" 2>&1
psql $SOCK -p 5433 -U neondb_owner -d postgres -c "DROP DATABASE IF EXISTS empty_restore WITH (FORCE);" >/dev/null
psql $SOCK -p 5433 -U neondb_owner -d postgres -c "CREATE DATABASE empty_restore;" >/dev/null
PGPASSWORD="$(cat "$LAB/pg/.superpass")" pg_restore --host 127.0.0.1 --port 5433 --username neondb_owner \
  --dbname empty_restore --no-owner --no-acl --exit-on-error "$OUT/item54.dump" 2>> "$OUT/item54.txt"
echo "restored_public_tables=$(psql "postgresql://neondb_owner:$(cat "$LAB/pg/.superpass")@127.0.0.1:5433/empty_restore?sslmode=verify-full&sslrootcert=$PGCA" -Atc "select count(*) from information_schema.tables where table_schema='public'")" >> "$OUT/item54.txt"
echo "archive_list_entries=$(pg_restore --list "$OUT/item54.dump" | grep -c '^[0-9]' )" >> "$OUT/item54.txt"

echo "## item 57/58: custody of temp work dirs and output files" > "$OUT/item57.txt"
ls -1d /tmp/opscore-pg-backup-* 2>/dev/null | wc -l | sed 's/^/work_dirs_before=/' >> "$OUT/item57.txt"
( cd "$REPO/backend" && node scripts/backup-postgres-encrypted.js ) > "$OUT/item57-backup.json" 2>/dev/null
ls -1d /tmp/opscore-pg-backup-* 2>/dev/null | wc -l | sed 's/^/work_dirs_after_success=/' >> "$OUT/item57.txt"
ls -1 "$OPSC_BACKUP_DIR" | grep -c '\.tmp$' | sed 's/^/tmp_files_after_success=/' >> "$OUT/item57.txt"
$PSQL_SRC -c "ALTER DATABASE opscore_http_acceptance CONNECTION LIMIT 0;" >/dev/null 2>&1
( cd "$REPO/backend" && OPSC_BACKUP_DATABASE_URL="${PGSRC/opscore_http_acceptance/absent_database}" \
  node scripts/backup-postgres-encrypted.js ) > "$OUT/item57-fail.json" 2> "$OUT/item57-fail.stderr"
$PSQL_SRC -c "ALTER DATABASE opscore_http_acceptance CONNECTION LIMIT -1;" >/dev/null 2>&1
ls -1d /tmp/opscore-pg-backup-* 2>/dev/null | wc -l | sed 's/^/work_dirs_after_failure=/' >> "$OUT/item57.txt"
ls -1 "$OPSC_BACKUP_DIR" | grep -c '\.tmp$' | sed 's/^/tmp_files_after_failure=/' >> "$OUT/item57.txt"
# Hard interruption: SIGKILL during pg_dump leaves whatever the OS had open.
( cd "$REPO/backend" && node scripts/backup-postgres-encrypted.js ) > /dev/null 2>&1 &
BG=$!; sleep 1.5; kill -9 $BG 2>/dev/null; wait $BG 2>/dev/null
ls -1d /tmp/opscore-pg-backup-* 2>/dev/null | wc -l | sed 's/^/work_dirs_after_sigkill=/' >> "$OUT/item57.txt"
find /tmp -maxdepth 2 -name '.pgpass' -perm 0600 2>/dev/null | wc -l | sed 's/^/pgpass_files_visible_after_sigkill=/' >> "$OUT/item57.txt"
stat -c '%a %n' "$OPSC_BACKUP_DIR" >> "$OUT/item57.txt"
stat -c '%a %n' "$OPSC_BACKUP_DIR"/*.aesgcm 2>/dev/null | tail -3 >> "$OUT/item57.txt"
stat -c '%a %n' "$OPSC_BACKUP_DIR/state.json" 2>/dev/null >> "$OUT/item57.txt"
for d in /tmp/opscore-pg-backup-*; do [ -d "$d" ] && stat -c '%a %n' "$d"; done >> "$OUT/item57.txt" 2>/dev/null

echo "## item 66: previous snapshot survives a failed new run" > "$OUT/item66.txt"
PREV=$(ls -1t "$OPSC_BACKUP_DIR"/*.aesgcm | head -1)
PREV_SHA=$(sha256sum "$PREV" | cut -d' ' -f1)
echo "previous_snapshot=$(basename "$PREV")" >> "$OUT/item66.txt"
echo "previous_sha256=$PREV_SHA" >> "$OUT/item66.txt"
( cd "$REPO/backend" && OPSC_BACKUP_ENCRYPTION_KEY=AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA= \
  node scripts/backup-postgres-encrypted.js ) > "$OUT/item66-fail.json" 2>&1
echo "failed_run_status=$(python3 -c "import json;print(json.load(open('$OUT/item66-fail.json'))['status'])" 2>/dev/null || echo unparsed)" >> "$OUT/item66.txt"
echo "previous_still_present=$([ -f "$PREV" ] && echo yes || echo no)" >> "$OUT/item66.txt"
echo "previous_sha_unchanged=$([ "$(sha256sum "$PREV" | cut -d' ' -f1)" = "$PREV_SHA" ] && echo yes || echo no)" >> "$OUT/item66.txt"
node "$SCRIPTDIR/decrypt.js" "$PREV" "$OUT/item66-decrypt.dump" > "$OUT/item66-decrypt.json" 2>&1
cat "$OUT/item66-decrypt.json" >> "$OUT/item66.txt"
echo "## item 58: permission modes of sensitive files" > "$OUT/item58.txt"
stat -c '%a %U:%G %n' "$OPSC_BACKUP_DIR" "$OPSC_BACKUP_DIR/state.json" "$LAB/keys/backup.key" >> "$OUT/item58.txt" 2>/dev/null
stat -c '%a %n' "$OPSC_BACKUP_DIR"/*.aesgcm | sort | uniq -c | head -3 >> "$OUT/item58.txt"
echo DONE
