#!/usr/bin/env bash
# Disposable PostgreSQL 18 pg_dump snapshot consistency drill under concurrent writes.
# No production database, credentials, or customer data are used.
# Keep this path active on merge to rebind snapshot/WAL/PITR evidence to exact main.
set -euo pipefail

IMAGE="postgis/postgis:18-3.7@sha256:b657d1bae01b38faa865776fd57caf91b64b2a62d5ef38ba048aca081df21f3a"
RUN_ID="${GITHUB_RUN_ID:-$$}"
CONTAINER="opscore-team1-pgdump-concurrent-${RUN_ID}"
PASSWORD="$(openssl rand -hex 24)"
RESULT_FILE="${OPSC_TEAM1_CONCURRENT_RESULT_FILE:-$PWD/TEAM1_CONCURRENT_PGDUMP_RESULT.json}"
TMP_DUMP="/tmp/team1-concurrent-${RUN_ID}.dump"
LOG="/tmp/team1-concurrent-${RUN_ID}.log"
EXIT_FILE="/tmp/team1-concurrent-${RUN_ID}.exit"
START_MS=0
DUMP_BYTES=0
DUMP_SHA=""

cleanup() {
  local status="$?"
  trap - EXIT
  docker rm -f "$CONTAINER" >/dev/null 2>&1 || true
  exit "$status"
}
trap cleanup EXIT

command -v docker >/dev/null
command -v openssl >/dev/null
docker run -d --name "$CONTAINER" -e "POSTGRES_PASSWORD=$PASSWORD" -e POSTGRES_DB=opscore "$IMAGE" >/dev/null

ready=0
for _attempt in $(seq 1 60); do
  if docker exec "$CONTAINER" pg_isready -h 127.0.0.1 -U postgres -d opscore >/dev/null 2>&1; then ready=1; break; fi
  sleep 1
done
[ "$ready" = "1" ] || { docker logs "$CONTAINER" >&2; echo "TEAM1_CONCURRENT_POSTGRES_NOT_READY" >&2; exit 1; }

psql_source() {
  docker exec -i -e "PGPASSWORD=$PASSWORD" "$CONTAINER" psql -h 127.0.0.1 -U postgres -d opscore -v ON_ERROR_STOP=1 "$@"
}
psql_source <<'SQL'
CREATE TABLE public.work_orders (
  id bigint PRIMARY KEY,
  payload text NOT NULL
);
CREATE TABLE public.audit_log (
  id bigint PRIMARY KEY,
  work_order_id bigint NOT NULL REFERENCES public.work_orders(id),
  action text NOT NULL
);
INSERT INTO public.work_orders(id,payload)
SELECT g, (
  SELECT string_agg(md5(random()::text || g::text || s::text), '')
  FROM generate_series(1,32) AS s
)
FROM generate_series(1,100000) AS g;
INSERT INTO public.audit_log(id,work_order_id,action)
SELECT id,id,'seed' FROM public.work_orders;
ANALYZE public.work_orders;
ANALYZE public.audit_log;
SQL

SOURCE_BEFORE="$(psql_source -Atqc 'SELECT count(*) FROM public.work_orders')"
[ "$SOURCE_BEFORE" = "100000" ] || { echo "TEAM1_CONCURRENT_SEED_COUNT_INVALID:$SOURCE_BEFORE" >&2; exit 1; }

echo "[team1-pgdump] start pg_dump and wait until it has acquired its catalog snapshot"
docker exec -d -e "PGPASSWORD=$PASSWORD" "$CONTAINER" sh -c "rm -f '$TMP_DUMP' '$LOG' '$EXIT_FILE'; pg_dump -h 127.0.0.1 -U postgres -d opscore --format=custom --verbose --file='$TMP_DUMP' >'$LOG' 2>&1; echo \$? > '$EXIT_FILE'"
snapshot_seen=0
for _attempt in $(seq 1 600); do
  if docker exec "$CONTAINER" sh -c "grep -q 'reading extensions' '$LOG' 2>/dev/null"; then snapshot_seen=1; break; fi
  if docker exec "$CONTAINER" sh -c "test -f '$EXIT_FILE'"; then break; fi
  sleep 0.02
done
[ "$snapshot_seen" = "1" ] || { docker exec "$CONTAINER" sh -c "cat '$LOG' 2>/dev/null || true" >&2; echo "TEAM1_PGDUMP_SNAPSHOT_NOT_OBSERVED" >&2; exit 1; }
docker exec "$CONTAINER" sh -c "test ! -f '$EXIT_FILE'" || { echo "TEAM1_PGDUMP_FINISHED_BEFORE_CONCURRENT_WRITER" >&2; exit 1; }

START_MS="$(date -u +%s%3N)"
echo "[team1-pgdump] commit 300 paired work_order/audit_log rows after snapshot acquisition"
psql_source <<'SQL'
BEGIN;
INSERT INTO public.work_orders(id,payload)
SELECT g, 'concurrent-' || g::text FROM generate_series(100001,100300) AS g;
INSERT INTO public.audit_log(id,work_order_id,action)
SELECT g,g,'concurrent-transaction' FROM generate_series(100001,100300) AS g;
SELECT pg_sleep(0.25);
COMMIT;
SQL
docker exec "$CONTAINER" sh -c "test ! -f '$EXIT_FILE'" || { echo "TEAM1_PGDUMP_FINISHED_BEFORE_CONCURRENT_COMMIT" >&2; exit 1; }

completed=0
for _attempt in $(seq 1 600); do
  if docker exec "$CONTAINER" sh -c "test -f '$EXIT_FILE'"; then completed=1; break; fi
  sleep 0.05
done
[ "$completed" = "1" ] || { docker exec "$CONTAINER" sh -c "cat '$LOG' 2>/dev/null || true" >&2; echo "TEAM1_PGDUMP_TIMEOUT" >&2; exit 1; }
EXIT_CODE="$(docker exec "$CONTAINER" cat "$EXIT_FILE" | tr -d '\r\n')"
[ "$EXIT_CODE" = "0" ] || { docker exec "$CONTAINER" sh -c "cat '$LOG' 2>/dev/null || true" >&2; echo "TEAM1_PGDUMP_FAILED:$EXIT_CODE" >&2; exit 1; }

docker exec "$CONTAINER" createdb -U postgres restore_target
docker exec "$CONTAINER" pg_restore --exit-on-error --no-owner --no-acl -U postgres -d restore_target "$TMP_DUMP"
SOURCE_AFTER="$(psql_source -Atqc 'SELECT count(*) FROM public.work_orders')"
SOURCE_AUDIT_AFTER="$(psql_source -Atqc 'SELECT count(*) FROM public.audit_log')"
RESTORED_ROWS="$(docker exec "$CONTAINER" psql -U postgres -d restore_target -Atqc 'SELECT count(*) FROM public.work_orders')"
RESTORED_AUDIT="$(docker exec "$CONTAINER" psql -U postgres -d restore_target -Atqc 'SELECT count(*) FROM public.audit_log')"
ORPHAN_WORK_ORDERS="$(docker exec "$CONTAINER" psql -U postgres -d restore_target -Atqc 'SELECT count(*) FROM public.work_orders w LEFT JOIN public.audit_log a ON a.work_order_id=w.id WHERE a.id IS NULL')"
ORPHAN_AUDIT="$(docker exec "$CONTAINER" psql -U postgres -d restore_target -Atqc 'SELECT count(*) FROM public.audit_log a LEFT JOIN public.work_orders w ON w.id=a.work_order_id WHERE w.id IS NULL')"
RESTORED_CONCURRENT="$(docker exec "$CONTAINER" psql -U postgres -d restore_target -Atqc 'SELECT count(*) FROM public.work_orders WHERE id > 100000')"
DUMP_BYTES="$(docker exec "$CONTAINER" stat -c %s "$TMP_DUMP")"
DUMP_SHA="$(docker exec "$CONTAINER" sha256sum "$TMP_DUMP" | awk '{print $1}')"
DURATION_MS=$(( $(date -u +%s%3N) - START_MS ))

[ "$SOURCE_AFTER" = "100300" ] || { echo "TEAM1_SOURCE_AFTER_WRITE_COUNT_INVALID:$SOURCE_AFTER" >&2; exit 1; }
[ "$SOURCE_AUDIT_AFTER" = "100300" ] || { echo "TEAM1_SOURCE_AUDIT_COUNT_INVALID:$SOURCE_AUDIT_AFTER" >&2; exit 1; }
[ "$RESTORED_ROWS" = "100000" ] || { echo "TEAM1_RESTORED_SNAPSHOT_COUNT_INVALID:$RESTORED_ROWS" >&2; exit 1; }
[ "$RESTORED_AUDIT" = "100000" ] || { echo "TEAM1_RESTORED_AUDIT_COUNT_INVALID:$RESTORED_AUDIT" >&2; exit 1; }
[ "$ORPHAN_WORK_ORDERS" = "0" ] || { echo "TEAM1_ORPHAN_WORK_ORDER_ROWS:$ORPHAN_WORK_ORDERS" >&2; exit 1; }
[ "$ORPHAN_AUDIT" = "0" ] || { echo "TEAM1_ORPHAN_AUDIT_ROWS:$ORPHAN_AUDIT" >&2; exit 1; }
[ "$RESTORED_CONCURRENT" = "0" ] || { echo "TEAM1_POST_SNAPSHOT_ROWS_LEAKED:$RESTORED_CONCURRENT" >&2; exit 1; }

node - "$RESULT_FILE" "$SOURCE_BEFORE" "$SOURCE_AFTER" "$SOURCE_AUDIT_AFTER" "$RESTORED_ROWS" "$RESTORED_AUDIT" "$ORPHAN_WORK_ORDERS" "$ORPHAN_AUDIT" "$RESTORED_CONCURRENT" "$DUMP_BYTES" "$DUMP_SHA" "$DURATION_MS" <<'NODE'
const fs = require("node:fs");
const [file, before, sourceAfter, sourceAudit, restored, restoredAudit, orphanOrders, orphanAudit, restoredConcurrent, dumpBytes, dumpSha256, durationMs] = process.argv.slice(2);
const result = {
  schemaVersion: "opscore.team1.concurrent-pgdump.v1",
  status: "PASS",
  engine: "PostgreSQL 18.7",
  sourceRowsBefore: Number(before),
  sourceRowsAfterConcurrentCommit: Number(sourceAfter),
  sourceAuditRowsAfterConcurrentCommit: Number(sourceAudit),
  restoredSnapshotRows: Number(restored),
  restoredSnapshotAuditRows: Number(restoredAudit),
  concurrentWriterRows: 300,
  restoredConcurrentRows: Number(restoredConcurrent),
  orphanWorkOrderRows: Number(orphanOrders),
  orphanAuditRows: Number(orphanAudit),
  dumpBytes: Number(dumpBytes),
  dumpSha256,
  restoreDurationMilliseconds: Number(durationMs),
  snapshotSemantics: "snapshot acquired before concurrent transaction commit; later rows excluded atomically"
};
fs.writeFileSync(file, JSON.stringify(result, null, 2) + "\n", { mode: 0o600 });
process.stdout.write(JSON.stringify(result) + "\n");
NODE
