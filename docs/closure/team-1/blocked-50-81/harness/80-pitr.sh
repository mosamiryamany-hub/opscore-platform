#!/usr/bin/env bash
# Items 72, 73: physical base backup + WAL archiving, then a restore to a
# named point in time. Proves which transactions are inside the recovered
# window and which are correctly excluded.
set -u
SCRIPTDIR=$(cd "$(dirname "$0")" && pwd); cd "$SCRIPTDIR"; . ./00-env.sh
OUT=$SCRIPTDIR/../raw/pitr; mkdir -p "$OUT"
PGPW=$(cat "$LAB/pg/.superpass")
PITR=$LAB/pg/pitr-recovery
rm -rf "$PITR"
PSQL="psql $PGSRC -Atc"

echo "## item 72/73: base backup + WAL replay to a target timestamp" > "$OUT/item72.txt"
echo "base_start_utc=$(date -u +%FT%TZ)" >> "$OUT/item72.txt"
PGPASSWORD="$PGPW" pg_basebackup -h 127.0.0.1 -p 5432 -U neondb_owner -D "$PITR" -X stream -c fast -P \
  > "$OUT/basebackup.log" 2>&1
echo "basebackup_exit=$?" >> "$OUT/item72.txt"
du -sh "$PITR" | cut -f1 | sed 's/^/basebackup_size=/' >> "$OUT/item72.txt"

$PSQL "create table if not exists pitr_markers (id bigserial primary key, label text, at timestamptz default now());" >/dev/null
$PSQL "insert into pitr_markers (label) values ('BEFORE_TARGET');" >/dev/null
$PSQL "select pg_switch_wal();" >/dev/null
sleep 1
TARGET=$(psql "$PGSRC" -Atc "select to_char(clock_timestamp() at time zone 'UTC','YYYY-MM-DD HH24:MI:SS.US')")
echo "recovery_target_utc=$TARGET" >> "$OUT/item72.txt"
sleep 1
$PSQL "insert into pitr_markers (label) values ('AFTER_TARGET');" >/dev/null
$PSQL "select pg_switch_wal();" >/dev/null
echo "rows_in_source=$(psql "$PGSRC" -Atc 'select count(*) from pitr_markers')" >> "$OUT/item72.txt"

# WAL segments must be present in the archive for the replay window.
WALCOUNT=$(ls -1 "$LAB/wal-archive" | wc -l)
echo "wal_segments_archived=$WALCOUNT" >> "$OUT/item72.txt"

cat >> "$PITR/postgresql.conf" <<CONF
port = 5434
listen_addresses = '127.0.0.1'
ssl = on
ssl_cert_file = '$LAB/tls/server.crt'
ssl_key_file = '$LAB/tls/server.key'
ssl_ca_file = '$LAB/tls/ca.crt'
restore_command = 'cp $LAB/wal-archive/%f %p'
recovery_target_time = '$TARGET+00'
recovery_target_action = 'promote'
CONF
touch "$PITR/recovery.signal"
pg_ctl -D "$PITR" -l "$LAB/pg/log/pitr.log" -o "-p 5434 -k /home/user/lab/pg/sock" start > "$OUT/pitr-start.log" 2>&1
echo "pg_ctl_exit=$?" >> "$OUT/item72.txt"
for i in $(seq 1 30); do
  STATE=$(psql -h /home/user/lab/pg/sock -p 5434 -U neondb_owner -d postgres -Atc "select pg_is_in_recovery()" 2>/dev/null)
  [ "$STATE" = "f" ] && break
  sleep 2
done
psql -h /home/user/lab/pg/sock -p 5434 -U neondb_owner -d postgres -Atc "select pg_is_in_recovery()" 2>/dev/null | sed 's/^/in_recovery=/' >> "$OUT/item72.txt"
tr '\0' '\n' < "$PITR/postmaster.opts" 2>/dev/null | head -2 >> "$OUT/item72.txt"
PITRDB="postgresql://neondb_owner:$PGPW@127.0.0.1:5434/opscore_http_acceptance?sslmode=verify-full&sslrootcert=$PGCA"
psql "$PITRDB" -Atc "select label from pitr_markers order by id" > "$OUT/recovered-markers.txt" 2>> "$OUT/item72.txt"
echo "recovered_rows=$(wc -l < "$OUT/recovered-markers.txt")" >> "$OUT/item72.txt"
echo "before_target_present=$(grep -c BEFORE_TARGET "$OUT/recovered-markers.txt")" >> "$OUT/item72.txt"
echo "after_target_present=$(grep -c AFTER_TARGET "$OUT/recovered-markers.txt")" >> "$OUT/item72.txt"
psql "$PITRDB" -Atc "select count(*) from work_orders" | sed 's/^/recovered_work_orders=/' >> "$OUT/item72.txt"
psql "$PITRDB" -Atc "select count(*) from attachments a join work_orders w on w.id=a.work_order_id" | sed 's/^/recovered_attachment_links=/' >> "$OUT/item72.txt"
pg_ctl -D "$PITR" stop -m fast >/dev/null 2>&1
echo DONE
