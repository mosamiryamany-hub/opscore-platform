#!/usr/bin/env bash
# Items 64, 65, 79: interruption during restore, concurrent writes during
# backup, and disk / network / certificate fault injection. Each case also
# proves the last known-good snapshot still restores afterwards.
set -u
SCRIPTDIR=$(cd "$(dirname "$0")" && pwd); cd "$SCRIPTDIR"; . ./00-env.sh
REPO=$(cd ../../../../.. && pwd); OUT=$SCRIPTDIR/../raw/faults; mkdir -p "$OUT"
B="$REPO/backend/scripts/backup-postgres-encrypted.js"
SOCK="-h /home/user/lab/pg/sock"
PGPW=$(cat "$LAB/pg/.superpass")

fresh_target() {
  psql $SOCK -p 5433 -U neondb_owner -d postgres -c "DROP DATABASE IF EXISTS restore_target WITH (FORCE);" >/dev/null 2>&1
  psql $SOCK -p 5433 -U neondb_owner -d postgres -c "CREATE DATABASE restore_target;" >/dev/null 2>&1
}
restore_into_target() {
  PGPASSWORD="$PGPW" PGSSLMODE=verify-full PGSSLROOTCERT="$PGCA" pg_restore \
    --host 127.0.0.1 --port 5433 --username neondb_owner --dbname restore_target \
    --no-owner --no-acl --exit-on-error "$1" 2>> "$2"
}

## item 65: writes that commit while pg_dump runs -------------------------
echo "## item 65: concurrent writes during backup" > "$OUT/item65.txt"
COUNT0=$(psql "$PGSRC" -Atc "select count(*) from work_orders")
(
  for i in $(seq 1 300); do
    psql "$PGSRC" -q -c "BEGIN; INSERT INTO work_orders (tenant_id, code, status, amount_cents, payload)
      SELECT id, 'CONC-$i', 'open', 1, '{}'::jsonb FROM tenants ORDER BY id LIMIT 1;
      INSERT INTO audit_log (tenant_id, actor, action, detail)
      SELECT tenant_id, 'concurrent-writer', 'conc.pair', jsonb_build_object('i',$i) FROM work_orders WHERE code='CONC-$i';
      COMMIT;" >/dev/null 2>&1
    sleep 0.02
  done
) & WRITER=$!
( cd "$REPO/backend" && node scripts/backup-postgres-encrypted.js ) > "$OUT/item65-backup.json" 2> "$OUT/item65.stderr"
wait $WRITER
COUNT1=$(psql "$PGSRC" -Atc "select count(*) from work_orders")
ART65=$OPSC_BACKUP_DIR/$(python3 -c "import json;print(json.load(open('$OUT/item65-backup.json'))['file'])")
rm -f "$OUT/item65.dump"; node "$SCRIPTDIR/decrypt.js" "$ART65" "$OUT/item65.dump" > "$OUT/item65-decrypt.json" 2>&1
fresh_target
restore_into_target "$OUT/item65.dump" "$OUT/item65.txt"
RDST="postgresql://neondb_owner:$PGPW@127.0.0.1:5433/restore_target?sslmode=verify-full&sslrootcert=$PGCA"
{
  echo "source_rows_before_backup=$COUNT0"
  echo "source_rows_after_writes=$COUNT1"
  echo "restored_rows=$(psql "$RDST" -Atc 'select count(*) from work_orders')"
  echo "restored_conc_rows=$(psql "$RDST" -Atc "select count(*) from work_orders where code like 'CONC-%'")"
  echo "orphan_pairs_wo_without_audit=$(psql "$RDST" -Atc "select count(*) from work_orders w where w.code like 'CONC-%' and not exists (select 1 from audit_log a where a.detail->>'i' = split_part(w.code,'-',2) and a.actor='concurrent-writer')")"
  echo "orphan_pairs_audit_without_wo=$(psql "$RDST" -Atc "select count(*) from audit_log a where a.actor='concurrent-writer' and not exists (select 1 from work_orders w where w.code = 'CONC-'||(a.detail->>'i'))")"
  echo "fk_attachments_wo_restored=$(psql "$RDST" -Atc 'select count(*) from attachments a join work_orders w on w.id=a.work_order_id')"
} >> "$OUT/item65.txt"

## item 64: host interruption during a restore ---------------------------
echo "## item 64: interruption mid-restore and retry" > "$OUT/item64.txt"
fresh_target
( PGPASSWORD="$PGPW" PGSSLMODE=verify-full PGSSLROOTCERT="$PGCA" pg_restore \
    --host 127.0.0.1 --port 5433 --username neondb_owner --dbname restore_target \
    --no-owner --no-acl "$OUT/item65.dump" > /dev/null 2>&1 ) & RPID=$!
sleep 1.2; kill -9 $RPID 2>/dev/null; pkill -9 -f "pg_restore.*restore_target" 2>/dev/null; wait $RPID 2>/dev/null
echo "interrupted_restore_kill=9" >> "$OUT/item64.txt"
echo "tables_after_interruption=$(psql "$RDST" -Atc "select count(*) from information_schema.tables where table_schema='public'")" >> "$OUT/item64.txt"
echo "rows_after_interruption=$(psql "$RDST" -Atc 'select count(*) from work_orders' 2>/dev/null || echo unreadable)" >> "$OUT/item64.txt"
DISC=$(psql "$RDST" -f "$SCRIPTDIR/fingerprint.sql" 2>/dev/null | md5sum | cut -d' ' -f1)
echo "fingerprint_after_interruption=$DISC" >> "$OUT/item64.txt"
echo "source_fingerprint=$(md5sum "$SCRIPTDIR/../raw/restore-drill/source-fingerprint.txt" | cut -d' ' -f1)" >> "$OUT/item64.txt"
fresh_target
restore_into_target "$OUT/item65.dump" "$OUT/item64-retry.txt"
RETRY=$(psql "$RDST" -f "$SCRIPTDIR/fingerprint.sql" | md5sum | cut -d' ' -f1)
echo "retry_fingerprint=$RETRY" >> "$OUT/item64.txt"
echo "retry_matches_source=$([ "$RETRY" = "$(md5sum "$SCRIPTDIR/../raw/restore-drill/source-fingerprint.txt" | cut -d' ' -f1)" ] && echo yes || echo no)" >> "$OUT/item64.txt"

## item 79: disk, network and certificate faults -------------------------
echo "## item 79: fault injection" > "$OUT/item79.txt"
GOOD=$(ls -1t $OPSC_BACKUP_DIR/*.aesgcm | head -1)
GOOD_SHA=$(sha256sum "$GOOD" | cut -d' ' -f1)
echo "last_good_snapshot=$(basename "$GOOD")" >> "$OUT/item79.txt"
echo "last_good_sha256=$GOOD_SHA" >> "$OUT/item79.txt"

echo "-- disk full (8 MiB tmpfs output volume)" >> "$OUT/item79.txt"
BEFORE=$(ls -1 "$LAB/tiny" | wc -l)
( cd "$REPO/backend" && OPSC_BACKUP_DIR="$LAB/tiny" node scripts/backup-postgres-encrypted.js ) \
  > "$OUT/item79-disk.json" 2>&1
echo "exit_code=$?" >> "$OUT/item79.txt"
echo "status=$(python3 -c "import json;print(json.load(open('$OUT/item79-disk.json'))['code'])" 2>/dev/null || echo UNPARSED)" >> "$OUT/item79.txt"
echo "files_left_on_small_volume=$(ls -1 "$LAB/tiny" | wc -l) (before=$BEFORE)" >> "$OUT/item79.txt"
echo "tmp_leftovers=$(ls -1d /tmp/opscore-pg-backup-* 2>/dev/null | wc -l)" >> "$OUT/item79.txt"

echo "-- network: database port unreachable" >> "$OUT/item79.txt"
( cd "$REPO/backend" && OPSC_BACKUP_DATABASE_URL="postgresql://neondb_owner:$PGPW@127.0.0.1:5499/opscore_http_acceptance" \
  node scripts/backup-postgres-encrypted.js ) > "$OUT/item79-net.json" 2>&1
echo "exit_code=$?" >> "$OUT/item79.txt"
grep -o 'BACKUP_TOOL_FAILED[^"]*' "$OUT/item79-net.json" | head -1 >> "$OUT/item79.txt"

echo "-- certificate: wrong CA / hostname" >> "$OUT/item79.txt"
( cd "$REPO/backend" && PGSSLROOTCERT="$LAB/tls/server.crt" node scripts/backup-postgres-encrypted.js ) \
  > "$OUT/item79-cert.json" 2>&1
echo "exit_code=$?" >> "$OUT/item79.txt"
grep -o 'BACKUP_TOOL_FAILED[^"]*' "$OUT/item79-cert.json" | head -1 >> "$OUT/item79.txt"
( cd "$REPO/backend" && PGSSLMODE=require NODE_ENV=production node scripts/backup-postgres-encrypted.js ) \
  > "$OUT/item79-tlsmode.json" 2>&1
echo "tls_mode_downgrade_exit=$?" >> "$OUT/item79.txt"
head -2 "$OUT/item79-tlsmode.json" >> "$OUT/item79.txt"
echo "last_good_still_present=$([ -f "$GOOD" ] && echo yes || echo no)" >> "$OUT/item79.txt"
echo "last_good_sha_unchanged=$([ "$(sha256sum "$GOOD" | cut -d' ' -f1)" = "$GOOD_SHA" ] && echo yes || echo no)" >> "$OUT/item79.txt"
rm -f "$OUT/item79-decrypt.dump"; node "$SCRIPTDIR/decrypt.js" "$GOOD" "$OUT/item79-decrypt.dump" > "$OUT/item79-decrypt.json" 2>&1
cat "$OUT/item79-decrypt.json" >> "$OUT/item79.txt"
echo DONE
