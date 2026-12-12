#!/usr/bin/env bash
# Real PostgreSQL 18 acceptance for ledger items 53 and 54.
# Keep this path active on merge so archive proof is rebound to the resulting exact main SHA.
# Item 53: pg_dump returning exit 0 with invalid bytes must never publish an archive.
# Item 54: a genuine empty-database custom archive must list and restore successfully.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
TMP="$(mktemp -d)"
CONTAINER="opscore-archive-acceptance-${GITHUB_RUN_ID:-$$}"
cleanup() {
  docker rm -f "$CONTAINER" >/dev/null 2>&1 || true
  rm -rf "$TMP"
}
trap cleanup EXIT

docker run -d --name "$CONTAINER" -e POSTGRES_PASSWORD=archive-test-only postgres:18 >/dev/null
ready=0
for _attempt in $(seq 1 60); do
  if docker exec "$CONTAINER" pg_isready -U postgres >/dev/null 2>&1; then
    ready=1
    break
  fi
  sleep 1
done
[ "$ready" = "1" ] || { echo "POSTGRES18_NOT_READY" >&2; exit 1; }

echo "[item54] create a genuinely empty PostgreSQL database and dump it"
docker exec "$CONTAINER" createdb -U postgres empty_lab
docker exec "$CONTAINER" pg_dump -U postgres --format=custom --file=/tmp/item54-empty.dump empty_lab
DUMP_BYTES="$(docker exec "$CONTAINER" stat -c '%s' /tmp/item54-empty.dump)"
[ "$DUMP_BYTES" -gt 0 ] || { echo "ITEM54_EMPTY_ARCHIVE_IS_ZERO_BYTES" >&2; exit 1; }
docker exec "$CONTAINER" pg_restore --list /tmp/item54-empty.dump > "$TMP/item54-toc.txt"
docker exec "$CONTAINER" createdb -U postgres empty_restore
docker exec "$CONTAINER" pg_restore -U postgres --exit-on-error -d empty_restore /tmp/item54-empty.dump
USER_TABLES="$(docker exec "$CONTAINER" psql -U postgres -d empty_restore -Atqc "SELECT count(*) FROM pg_catalog.pg_tables WHERE schemaname NOT IN ('pg_catalog','information_schema');")"
[ "$USER_TABLES" = "0" ] || { echo "ITEM54_RESTORE_NOT_EMPTY: $USER_TABLES" >&2; exit 1; }
echo "ITEM54_PASS: PostgreSQL 18 custom archive bytes=$DUMP_BYTES; pg_restore --list PASS; restored user tables=$USER_TABLES"

echo "[item53] simulate pg_dump exit 0 with invalid archive bytes; require real pg_restore to reject"
mkdir -p "$TMP/fake-bin" "$TMP/output"
cat > "$TMP/fake-bin/pg_dump" <<'FAKE_DUMP'
#!/usr/bin/env bash
set -euo pipefail
output=""
while [ "$#" -gt 0 ]; do
  if [ "$1" = "--file" ]; then
    shift
    output="$1"
  fi
  shift
done
[ -n "$output" ] || exit 91
printf 'not a PostgreSQL custom archive\n' > "$output"
exit 0
FAKE_DUMP
cat > "$TMP/fake-bin/pg_restore" <<'REAL_RESTORE'
#!/usr/bin/env bash
set -euo pipefail
archive="${@: -1}"
docker cp "$archive" "$OPSC_TEST_PG_CONTAINER:/tmp/item53-invalid.dump" >/dev/null
exec docker exec "$OPSC_TEST_PG_CONTAINER" pg_restore --list /tmp/item53-invalid.dump
REAL_RESTORE
chmod 700 "$TMP/fake-bin/pg_dump" "$TMP/fake-bin/pg_restore"

set +e
PATH="$TMP/fake-bin:$PATH" \
OPSC_TEST_PG_CONTAINER="$CONTAINER" \
OPSC_BACKUP_DATABASE_URL="postgresql://postgres:unused@127.0.0.1:5432/postgres" \
OPSC_BACKUP_ENCRYPTION_KEY="$(openssl rand -base64 32)" \
OPSC_BACKUP_DIR="$TMP/output" \
NODE_ENV=test \
node "$ROOT/backend/scripts/backup-postgres-encrypted.js" > "$TMP/item53.stdout" 2> "$TMP/item53.stderr"
backup_status=$?
set -e

[ "$backup_status" -ne 0 ] || { echo "ITEM53_FALSE_SUCCESS_ACCEPTED" >&2; exit 1; }
grep -q 'BACKUP_TOOL_FAILED:pg_restore' "$TMP/item53.stderr" || {
  cat "$TMP/item53.stderr" >&2
  echo "ITEM53_DID_NOT_FAIL_AT_ARCHIVE_VALIDATION" >&2
  exit 1
}
PUBLISHED="$(find "$TMP/output" -maxdepth 1 -type f -name 'opscore-*.pgdump.aesgcm' -print -quit)"
[ -z "$PUBLISHED" ] || { echo "ITEM53_INVALID_ARCHIVE_WAS_PUBLISHED" >&2; exit 1; }
TEMP_ARTIFACT="$(find "$TMP/output" -maxdepth 1 -type f -name '*.tmp' -print -quit)"
[ -z "$TEMP_ARTIFACT" ] || { echo "ITEM53_TEMP_ARTIFACT_REMAINS" >&2; exit 1; }
echo "ITEM53_PASS: pg_dump exit 0 + invalid bytes rejected by PostgreSQL 18 pg_restore; no final or temporary artifact published"
