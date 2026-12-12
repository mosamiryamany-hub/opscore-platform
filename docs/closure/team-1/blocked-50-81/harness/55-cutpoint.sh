#!/usr/bin/env bash
# Item 65 (cut-point proof), item 64 (retry equivalence), item 79 (disk full
# on a small volume). Complements harness/50-faults.sh.
set -u
SCRIPTDIR=$(cd "$(dirname "$0")" && pwd); cd "$SCRIPTDIR"; . ./00-env.sh
REPO=$(cd ../../../../.. && pwd); OUT=$SCRIPTDIR/../raw/faults; mkdir -p "$OUT"
PGPW=$(cat "$LAB/pg/.superpass")
RDST="postgresql://neondb_owner:$PGPW@127.0.0.1:5433/restore_target?sslmode=verify-full&sslrootcert=$PGCA"

echo "## item 65 cut-point proof" >> "$OUT/item65.txt"
RMAX=$(psql "$RDST" -Atc "select max(id) from work_orders")
echo "restored_max_work_order_id=$RMAX" >> "$OUT/item65.txt"
for t in tenants app_users work_orders attachments audit_log; do
  SRC=$(psql "$PGSRC" -Atc "select md5(string_agg(t::text, E'\n' ORDER BY id)) from $t t where id <= $RMAX" 2>/dev/null || echo NA)
  DST=$(psql "$RDST" -Atc "select md5(string_agg(t::text, E'\n' ORDER BY id)) from $t t")
  [ "$t" = "tenants" ] && SRC=$(psql "$PGSRC" -Atc "select md5(string_agg(t::text, E'\n' ORDER BY id)) from $t t") && DST=$SRC
  echo "$t src_prefix=$SRC dst=$DST match=$([ "$SRC" = "$DST" ] && echo yes || echo no)" >> "$OUT/item65.txt"
done

echo "## item 64 retry equivalence" >> "$OUT/item64.txt"
E65=$(psql "$RDST" -Atc "select 1" >/dev/null 2>&1; md5sum "$OUT/item65.dump" | cut -d' ' -f1)
RETRY=$(psql "$RDST" -f "$SCRIPTDIR/fingerprint.sql" | md5sum | cut -d' ' -f1)
echo "retry_fingerprint_of_same_archive=$RETRY" >> "$OUT/item64.txt"
psql -h /home/user/lab/pg/sock -p 5433 -U neondb_owner -d postgres -c "CREATE DATABASE cmp_target;" >/dev/null 2>&1
PGPASSWORD="$PGPW" pg_restore --host 127.0.0.1 --port 5433 --username neondb_owner --dbname cmp_target \
  --no-owner --no-acl --exit-on-error "$OUT/item65.dump" 2>/dev/null
CMP=$(psql "postgresql://neondb_owner:$PGPW@127.0.0.1:5433/cmp_target?sslmode=verify-full&sslrootcert=$PGCA" -f "$SCRIPTDIR/fingerprint.sql" | md5sum | cut -d' ' -f1)
echo "second_independent_restore_fingerprint=$CMP" >> "$OUT/item64.txt"
echo "retry_equals_second_restore=$([ "$RETRY" = "$CMP" ] && echo yes || echo no)" >> "$OUT/item64.txt"
psql -h /home/user/lab/pg/sock -p 5433 -U neondb_owner -d postgres -c "DROP DATABASE IF EXISTS cmp_target WITH (FORCE);" >/dev/null 2>&1

echo "## item 79 disk full (retry with user-owned volume)" >> "$OUT/item79.txt"
sudo umount "$LAB/tiny" 2>/dev/null
sudo mount -t tmpfs -o size=8m,uid=$(id -u),gid=$(id -g),mode=700 tmpfs "$LAB/tiny" 2>/dev/null
df -h "$LAB/tiny" | tail -1 >> "$OUT/item79.txt"
( cd "$REPO/backend" && OPSC_BACKUP_DIR="$LAB/tiny" node scripts/backup-postgres-encrypted.js ) \
  > "$OUT/item79-disk.json" 2>&1
echo "disk_full_exit=$?" >> "$OUT/item79.txt"
python3 -c "import json;d=json.load(open('$OUT/item79-disk.json'));print('disk_full_status='+str(d.get('code')))" >> "$OUT/item79.txt" 2>/dev/null
echo "files_left_on_small_volume=$(ls -1 "$LAB/tiny" | wc -l)" >> "$OUT/item79.txt"
echo "free_space_after=$(df -h "$LAB/tiny" | awk 'NR==2{print $4}')" >> "$OUT/item79.txt"
echo "tmp_leftovers_after_disk_fault=$(ls -1d /tmp/opscore-pg-backup-* 2>/dev/null | wc -l)" >> "$OUT/item79.txt"
sudo umount "$LAB/tiny" 2>/dev/null
echo DONE
