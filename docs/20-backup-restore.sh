#!/usr/bin/env bash
# Item 53/67/77/78: real backup -> real decrypt -> real restore -> content compare.
# Records wall-clock timings for the RPO/RTO measurement (item 78).
set -euo pipefail
SCRIPTDIR=$(cd "$(dirname "$0")" && pwd)
cd "$SCRIPTDIR"
. ./00-env.sh
REPO=$(cd ../../../../.. && pwd)
OUT=$(realpath -m "$SCRIPTDIR/../${1:-raw/restore-drill}")
mkdir -p "$OUT"
T0=$(date -u +%FT%TZ); S0=$(date +%s.%N)
# RPO anchor: the newest committed business transaction at backup start.
psql "$PGSRC" -Atc "select coalesce(max(updated_at)::text,'') from work_orders" > "$OUT/rpo-newest-committed-tx.txt"
psql "$PGSRC" -f "$SCRIPTDIR/fingerprint.sql" > "$OUT/source-fingerprint.txt"
cd "$REPO/backend"
node scripts/backup-postgres-encrypted.js > "$OUT/backup.json" 2> "$OUT/backup.stderr"
S1=$(date +%s.%N)
ART=$OPSC_BACKUP_DIR/$(node -e "console.log(require('$OUT/backup.json').file)")
cd "$SCRIPTDIR"
rm -f "$OUT/restored.pgdump"
node "$SCRIPTDIR/decrypt.js" "$ART" "$OUT/restored.pgdump" > "$OUT/decrypt.json" 2> "$OUT/decrypt.stderr"
S2=$(date +%s.%N)
psql -h /home/user/lab/pg/sock -p 5433 -U neondb_owner -d postgres -c "DROP DATABASE IF EXISTS restore_target WITH (FORCE);" >/dev/null
psql -h /home/user/lab/pg/sock -p 5433 -U neondb_owner -d postgres -c "CREATE DATABASE restore_target;" >/dev/null
S3=$(date +%s.%N)
PGPASSWORD="$(cat "$LAB/pg/.superpass")" PGSSLMODE=verify-full PGSSLROOTCERT="$PGCA" \
pg_restore --host 127.0.0.1 --port 5433 --username neondb_owner --dbname restore_target \
  --no-owner --no-acl --exit-on-error "$OUT/restored.pgdump" 2> "$OUT/pg_restore.stderr"
S4=$(date +%s.%N)
psql "$PGDST" -f "$SCRIPTDIR/fingerprint.sql" > "$OUT/restored-fingerprint.txt"
S5=$(date +%s.%N)
diff -u "$OUT/source-fingerprint.txt" "$OUT/restored-fingerprint.txt" > "$OUT/fingerprint.diff" && FPRC=0 || FPRC=1
sha256sum "$ART" "$OUT/restored.pgdump" > "$OUT/artifact-sha256.txt"
python3 - "$OUT" "$T0" "$S0" "$S1" "$S2" "$S3" "$S4" "$S5" "$FPRC" <<'PY' > "$OUT/timings.json"
import json,sys
out,t0,s0,s1,s2,s3,s4,s5,fprc=sys.argv[1:]
f=lambda a:round(float(a),6)
s0,s1,s2,s3,s4,s5=map(f,(s0,s1,s2,s3,s4,s5))
print(json.dumps({"startUtc":t0,"units":"seconds",
 "backupSeconds":round(s1-s0,3),"decryptSeconds":round(s2-s1,3),"dropCreateSeconds":round(s3-s2,3),
 "pgRestoreSeconds":round(s4-s3,3),"verifyFingerprintSeconds":round(s5-s4,3),
 "rtoSeconds":round(s5-s0,3),"fingerprintMatch":fprc=="0"},indent=1))
PY
cat "$OUT/timings.json"
