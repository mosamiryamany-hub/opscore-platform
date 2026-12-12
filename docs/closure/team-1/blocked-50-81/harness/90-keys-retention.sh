#!/usr/bin/env bash
# Items 70, 74, 76, and the item 68 credential-probe record.
set -u
SCRIPTDIR=$(cd "$(dirname "$0")" && pwd); cd "$SCRIPTDIR"; . ./00-env.sh
REPO=$(cd ../../../../.. && pwd); OUT=$SCRIPTDIR/../raw/keys; mkdir -p "$OUT"
cd "$REPO/backend"

echo "## item 76: key rotation still reads older archives" > "$OUT/item76.txt"
K1=$(cat "$LAB/keys/backup.key")
head -c 32 /dev/urandom | base64 | tr -d '\n' > "$LAB/keys/backup.key.v2"; chmod 600 "$LAB/keys/backup.key.v2"
K2=$(cat "$LAB/keys/backup.key.v2")
echo "key_id_v1=$(printf '%s' "$K1" | base64 -d | sha256sum | cut -c1-16)" >> "$OUT/item76.txt"
echo "key_id_v2=$(printf '%s' "$K2" | base64 -d | sha256sum | cut -c1-16)" >> "$OUT/item76.txt"
OLD_ART=$(ls -1t $OPSC_BACKUP_DIR/*.aesgcm | tail -1)
OPSC_BACKUP_ENCRYPTION_KEY="$K2" node scripts/backup-postgres-encrypted.js > "$OUT/backup-k2.json" 2>&1
NEW_ART=$OPSC_BACKUP_DIR/$(python3 -c "import json;print(json.load(open('$OUT/backup-k2.json'))['file'])")
try() { # label key archive
  rm -f "$OUT/tmp.dump"
  OPSC_BACKUP_ENCRYPTION_KEY="$2" node "$SCRIPTDIR/decrypt.js" "$3" "$OUT/tmp.dump" 2>/dev/null | python3 -c "
import json,sys
d=json.load(sys.stdin); print('$1 ->', d['status'], d.get('message',''))" >> "$OUT/item76.txt"
}
try "v1_key_on_v1_archive" "$K1" "$OLD_ART"
try "v2_key_on_v2_archive" "$K2" "$NEW_ART"
try "v2_key_on_v1_archive" "$K2" "$OLD_ART"
try "v1_key_on_v2_archive" "$K1" "$NEW_ART"
cp "$NEW_ART" "$OUT/rotated-archive.aesgcm"

echo "## item 74: key material separation from archive media" > "$OUT/item74.txt"
python3 - "$OPSC_BACKUP_DIR" "$K1" <<'PY' >> "$OUT/item74.txt"
import sys,glob,base64,os
d,k=sys.argv[1],sys.argv[2]
raw=base64.b64decode(k)
found=[]
for f in glob.glob(os.path.join(d,'*.aesgcm')):
    b=open(f,'rb').read()
    if raw in b or k.encode() in b: found.append(os.path.basename(f))
print('archives_scanned=%d'%len(glob.glob(os.path.join(d,'*.aesgcm'))))
print('archives_containing_key_material=%d'%len(found))
PY
psql "$PGSRC" -Atc "select count(*) from pg_proc where prosrc like '%OPSCORE-BACKUP-AESGCM%'" | sed 's/^/db_functions_with_backup_key_literal=/' >> "$OUT/item74.txt"
stat -c '%a %U:%G %n' "$LAB/keys/backup.key" "$OPSC_BACKUP_DIR" >> "$OUT/item74.txt"
echo "key_file_inside_backup_dir=$(case "$LAB/keys" in "$OPSC_BACKUP_DIR"*) echo yes;; *) echo no;; esac)" >> "$OUT/item74.txt"

echo "## item 70: retention policy deletes only expired snapshots" > "$OUT/item70.txt"
RD=$LAB/retention; rm -rf "$RD"; mkdir -p "$RD"
cp "$OLD_ART" "$RD/opscore-2026-10-31T00-00-00-000Z-expired0000000000.pgdump.aesgcm"
touch -d '40 days ago' "$RD/opscore-2026-10-31T00-00-00-000Z-expired0000000000.pgdump.aesgcm"
cp "$OLD_ART" "$RD/opscore-2026-12-10T00-00-00-000Z-recent00000000000.pgdump.aesgcm"
touch -d '1 day ago' "$RD/opscore-2026-12-10T00-00-00-000Z-recent00000000000.pgdump.aesgcm"
echo "not-a-snapshot.txt" > "$RD/not-a-snapshot.txt"
echo "before_files=$(ls -1 "$RD" | tr '\n' ' ')" >> "$OUT/item70.txt"
( OPSC_BACKUP_DIR="$RD" OPSC_BACKUP_RETENTION_DAYS=35 node scripts/backup-postgres-encrypted.js ) > "$OUT/item70-run.json" 2>&1
echo "run_status=$(python3 -c "import json;print(json.load(open('$OUT/item70-run.json'))['status'])" 2>/dev/null)" >> "$OUT/item70.txt"
echo "after_files=$(ls -1 "$RD" | tr '\n' ' ')" >> "$OUT/item70.txt"
echo "expired_present=$([ -f "$RD/opscore-2026-10-31T00-00-00-000Z-expired0000000000.pgdump.aesgcm" ] && echo yes || echo no)" >> "$OUT/item70.txt"
echo "recent_present=$([ -f "$RD/opscore-2026-12-10T00-00-00-000Z-recent00000000000.pgdump.aesgcm" ] && echo yes || echo no)" >> "$OUT/item70.txt"
echo "non_snapshot_file_untouched=$([ -f "$RD/not-a-snapshot.txt" ] && echo yes || echo no)" >> "$OUT/item70.txt"

echo "## item 68: off-host credential probe (no B2 credentials issued to this agent)" > "$OUT/item68.txt"
node scripts/offhost-backup-s3.js --help > /dev/null 2>&1
echo "offhost_cli_help_exit=$?" >> "$OUT/item68.txt"
env -u AWS_ACCESS_KEY_ID -u AWS_SECRET_ACCESS_KEY node scripts/offhost-backup-s3.js > "$OUT/item68-probe.json" 2>&1
echo "probe_exit=$?" >> "$OUT/item68.txt"
head -c 400 "$OUT/item68-probe.json" >> "$OUT/item68.txt"; echo >> "$OUT/item68.txt"
echo DONE
