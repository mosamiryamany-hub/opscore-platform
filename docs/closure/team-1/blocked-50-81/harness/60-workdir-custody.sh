#!/usr/bin/env bash
# Item 57: workspace custody under success, failure, SIGTERM and SIGKILL,
# including the orphan sweep that recovers a SIGKILL workspace.
set -u
SCRIPTDIR=$(cd "$(dirname "$0")" && pwd); cd "$SCRIPTDIR"; . ./00-env.sh
REPO=$(cd ../../../../.. && pwd); OUT=$SCRIPTDIR/../raw/filesystem; mkdir -p "$OUT"
echo "## item 57: workspace custody after the orphan-sweep change" > "$OUT/item57-fix.txt"
count() { ls -1d /tmp/opscore-pg-backup-* 2>/dev/null | wc -l; }
cd "$REPO/backend"
echo "work_dirs_before=$(count)" >> "$OUT/item57-fix.txt"
node scripts/backup-postgres-encrypted.js > /dev/null 2>&1
echo "after_success=$(count)" >> "$OUT/item57-fix.txt"

node scripts/backup-postgres-encrypted.js > /dev/null 2>&1 &
BG=$!; sleep 1.0; kill -TERM $BG; wait $BG; echo "sigterm_exit=$?" >> "$OUT/item57-fix.txt"
echo "after_sigterm=$(count)" >> "$OUT/item57-fix.txt"

node scripts/backup-postgres-encrypted.js > /dev/null 2>&1 &
BG=$!; sleep 1.0; kill -9 $BG; wait $BG 2>/dev/null
echo "after_sigkill=$(count)" >> "$OUT/item57-fix.txt"
ORPHAN=$(ls -1d /tmp/opscore-pg-backup-* 2>/dev/null | head -1)
echo "orphan_dir_mode=$(stat -c '%a' "$ORPHAN" 2>/dev/null)" >> "$OUT/item57-fix.txt"
echo "orphan_pgpass_mode=$(stat -c '%a' "$ORPHAN/.pgpass" 2>/dev/null)" >> "$OUT/item57-fix.txt"
OPSC_BACKUP_WORKDIR_GRACE_MS=0 node scripts/backup-postgres-encrypted.js > /dev/null 2>&1
echo "after_sweep_run=$(count)" >> "$OUT/item57-fix.txt"
echo "orphan_swept=$([ -d "$ORPHAN" ] && echo no || echo yes)" >> "$OUT/item57-fix.txt"
echo "tmp_files_in_output=$(ls -1 $OPSC_BACKUP_DIR | grep -c '\.tmp$')" >> "$OUT/item57-fix.txt"
echo DONE
