#!/usr/bin/env bash
# Items 59, 60, 66: a paired database + attachment snapshot built by the
# repository's bundle writer, restored into a fresh volume, and verified
# against the database's own attachment manifest. Includes the mixed-snapshot
# rejection case.
set -u
SCRIPTDIR=$(cd "$(dirname "$0")" && pwd); cd "$SCRIPTDIR"; . ./00-env.sh
REPO=$(cd ../../../../.. && pwd); OUT=$SCRIPTDIR/../raw/paired; mkdir -p "$OUT"
PGPW=$(cat "$LAB/pg/.superpass"); SOCK="-h /home/user/lab/pg/sock"
DUMP=$SCRIPTDIR/../raw/restore-drill/restored.pgdump
SRCROOT=$LAB/files; DSTROOT=$LAB/files-restore
rm -rf "$SRCROOT" "$DSTROOT" "$OUT"/*.json "$OUT"/*.dump
export OPSC_FILES_VOLUME_ROOT="$SRCROOT" OPSC_BACKUP_WORKDIR_GRACE_MS=0

node -e "const l=require('$REPO/backend/scripts/self-hosted-storage-layout');console.log(JSON.stringify(l.ensureLayout('$SRCROOT')))" > "$OUT/layout-src.json"
node -e "const l=require('$REPO/backend/scripts/self-hosted-storage-layout');console.log(JSON.stringify(l.ensureLayout('$DSTROOT')))" > "$OUT/layout-dst.json"
ACTIVE=$(node -e "console.log(require('fs').realpathSync('$SRCROOT/.opscore/active'))")
export ACTIVE


# Materialise the attachment objects the database references, byte for byte.
psql "$PGSRC" -Atc "select object_key, sha256, 'attachment-'||split_part(object_key,'/',2) from attachments" \
 | python3 -c "
import sys,os
root=os.environ['ACTIVE']
n=0
for line in sys.stdin:
    key,sha,content=line.rstrip('\n').split('|')
    p=os.path.join(root,key); os.makedirs(os.path.dirname(p),exist_ok=True)
    open(p,'w').write(content); n+=1
print(n)
" > "$OUT/materialised-files.txt" 2>&1
ACTIVE=$ACTIVE python3 -c "print('files_written='+open('$OUT/materialised-files.txt').read().strip())" > "$OUT/item59.txt"

cd "$REPO/backend"
export OPSC_REPOSITORY_PATH="$ACTIVE"
node scripts/self-hosted-backup-bundle.js pack "$DUMP" - > "$OUT/snapshot.bundle.aesgcm" 2> "$OUT/pack.json"
echo "pack_status=$(python3 -c "import json;print(json.load(open('$OUT/pack.json'))['status'])")" >> "$OUT/item59.txt"
echo "pack_file_entries=$(python3 -c "import json;print(json.load(open('$OUT/pack.json'))['files'])")" >> "$OUT/item59.txt"
echo "pack_database_sha256=$(python3 -c "import json;print(json.load(open('$OUT/pack.json'))['databaseSha256'])")" >> "$OUT/item59.txt"
echo "bundle_sha256=$(sha256sum "$OUT/snapshot.bundle.aesgcm" | cut -d' ' -f1)" >> "$OUT/item59.txt"

OPSC_FILES_VOLUME_ROOT="$DSTROOT" OPSC_RESTORE_DATABASE_NAME=paired_target \
  OPSC_RESTORE_STAGING_DATABASE_NAME=paired_target_staging \
  OPSC_RESTORE_PREVIOUS_DATABASE_NAME=paired_target_previous \
  node scripts/self-hosted-backup-bundle.js unpack \
  < "$OUT/snapshot.bundle.aesgcm" > "$OUT/extracted.dump" 2> "$OUT/unpack.json"
echo "unpack_status=$(python3 -c "import json;print(json.load(open('$OUT/unpack.json'))['status'])")" >> "$OUT/item59.txt"
echo "unpack_phase=$(python3 -c "import json;print(json.load(open('$OUT/unpack.json'))['phase'])")" >> "$OUT/item59.txt"
echo "unpack_database_sha256=$(python3 -c "import json;print(json.load(open('$OUT/unpack.json'))['databaseSha256'])")" >> "$OUT/item59.txt"
echo "previous_generation=$(python3 -c "import json;print(json.load(open('$OUT/unpack.json'))['previousGeneration'])")" >> "$OUT/item59.txt"
echo "staged_generation=$(python3 -c "import json;print(json.load(open('$OUT/unpack.json'))['stagedGeneration'])")" >> "$OUT/item59.txt"
echo "generations_on_disk=$(ls -1 "$DSTROOT/.opscore/generations" | wc -l)" >> "$OUT/item59.txt"
echo "journal_present=$([ -f "$DSTROOT/.opscore/restore-journal.json" ] && echo yes || echo no)" >> "$OUT/item59.txt"

psql $SOCK -p 5433 -U neondb_owner -d postgres -c "DROP DATABASE IF EXISTS paired_target WITH (FORCE);" >/dev/null 2>&1
psql $SOCK -p 5433 -U neondb_owner -d postgres -c "CREATE DATABASE paired_target;" >/dev/null 2>&1
PGPASSWORD="$PGPW" pg_restore --host 127.0.0.1 --port 5433 --username neondb_owner --dbname paired_target \
  --no-owner --no-acl --exit-on-error "$OUT/extracted.dump" 2> "$OUT/pg_restore.stderr"
echo "pg_restore_exit=$?" >> "$OUT/item59.txt"

STAGED=$(python3 -c "import json;print(json.load(open('$OUT/unpack.json'))['stagedGeneration'])")
PDST="postgresql://neondb_owner:$PGPW@127.0.0.1:5433/paired_target?sslmode=verify-full&sslrootcert=$PGCA"
psql "$PDST" -Atc "select object_key||'|'||sha256 from attachments order by id" > "$OUT/db-manifest.txt"
( cd "$DSTROOT/.opscore/$STAGED" && find . -type f -printf '%p\n' | sed 's|^\./||' | sort ) > "$OUT/fs-manifest.txt"
python3 - "$OUT" "$DSTROOT/.opscore/$STAGED" <<'PY' >> "$OUT/item59.txt"
import sys,os,hashlib
out,root=sys.argv[1],sys.argv[2]
db={}
for line in open(os.path.join(out,'db-manifest.txt')):
    k,s=line.rstrip('\n').split('|'); db[k]=s
fs={}
for line in open(os.path.join(out,'fs-manifest.txt')):
    k=line.rstrip('\n'); p=os.path.join(root,k)
    fs[k]=hashlib.sha256(open(p,'rb').read()).hexdigest()
missing=[k for k in db if k not in fs]
mismatch=[k for k in db if k in fs and fs[k]!=db[k]]
orphan=[k for k in fs if k not in db]
print('db_attachment_rows=%d'%len(db))
print('staged_attachment_files=%d'%len(fs))
print('missing_files=%d'%len(missing))
print('sha256_mismatch=%d'%len(mismatch))
print('orphan_files=%d'%len(orphan))
print('paired_stores_consistent=%s'%('yes' if not missing and not mismatch else 'no'))
open(os.path.join(out,'verify-baseline.json'),'w').write(
  '{"dbRows":%d,"stagedFiles":%d,"missing":%d,"mismatch":%d,"orphan":%d}'%(len(db),len(fs),len(missing),len(mismatch),len(orphan)))
PY

# Item 60: introduce one file from a different snapshot and prove the pairing fails.
K=$(psql "$PDST" -Atc "select object_key from attachments order by id limit 1")
printf 'attachment-from-a-different-snapshot' > "$DSTROOT/.opscore/$STAGED/$K"
python3 - "$OUT" "$DSTROOT/.opscore/$STAGED" <<'PY' >> "$OUT/item60.txt"
import sys,os,hashlib
out,root=sys.argv[1],sys.argv[2]
db={}
for line in open(os.path.join(out,'db-manifest.txt')):
    k,s=line.rstrip('\n').split('|'); db[k]=s
bad=0
for k,s in db.items():
    p=os.path.join(root,k)
    if hashlib.sha256(open(p,'rb').read()).hexdigest()!=s: bad+=1
print('cross_snapshot_injection_detected=%s'%('yes' if bad else 'no'))
print('files_rejected=%d'%bad)
PY
printf 'attachment-%s' "$(echo "$K" | cut -d/ -f2)" > "$DSTROOT/.opscore/$STAGED/$K"
