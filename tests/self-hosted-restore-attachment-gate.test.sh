#!/usr/bin/env bash
# Negative guard for the self-hosted restore path.
# Defect this locks out: `restore` printed RESTORE_OK (exit 0) even when the
# attachments archive was missing, empty, or failed to extract — reporting a
# successful restore of data that was never restored.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
SRC="$ROOT/install.sh"
[ -f "$SRC" ] || { echo "FAIL install.sh missing"; exit 1; }

# Extract the function that owns RESTORE_OK (from its definition line to the closing brace).
FN="$(awk '
  BEGIN{ depth=0; started=0 }
  !started && /^[A-Za-z_][A-Za-z0-9_]*\(\) *\{/ { name=$0; buf=""; started=0; collecting=1; buf=$0"\n"; collecting=1; started=0; next }
  collecting { buf=buf $0"\n" }
  { }
' "$SRC" | head -0)"

mapfile -t LINES < "$SRC"
OK_IDX=-1; DEF_IDX=-1
for i in "${!LINES[@]}"; do
  if [ "$OK_IDX" -lt 0 ] && grep -q 'log "RESTORE_OK' <<<"${LINES[$i]}"; then OK_IDX=$i; fi
done
[ "$OK_IDX" -ge 0 ] || { echo "FAIL RESTORE_OK emission not found"; exit 1; }
# walk back to the owning function definition
for ((i=OK_IDX; i>=0; i--)); do
  if grep -qE '^[A-Za-z_][A-Za-z0-9_]*\(\) *\{' <<<"${LINES[$i]}"; then DEF_IDX=$i; break; fi
done
[ "$DEF_IDX" -ge 0 ] || { echo "FAIL owning function not found"; exit 1; }
BODY="$(printf '%s\n' "${LINES[@]:DEF_IDX:OK_IDX-DEF_IDX+1}")"

fail(){ echo "FAIL $1"; exit 1; }

# 1. RESTORE_OK must not be reachable unconditionally after a swallowed tar failure.
grep -qE '\|\| *log "WARN attachment archive restore failed' <<<"$BODY" \
  && fail "tar extraction failure is still swallowed by || log"
# 2. The two withholding reasons must exist and precede RESTORE_OK.
MISS="$(grep -n 'ATTACHMENT_ARCHIVE_MISSING' <<<"$BODY" | cut -d: -f1)"
EXTR="$(grep -n 'ATTACHMENT_RESTORE_FAILED' <<<"$BODY" | cut -d: -f1)"
VOLM="$(grep -n 'ATTACHMENT_VOLUME_UNVERIFIED' <<<"$BODY" | cut -d: -f1)"
OKL="$(grep -n 'log "RESTORE_OK' <<<"$BODY" | cut -d: -f1)"
[ -n "${MISS:-}" ] || fail "ATTACHMENT_ARCHIVE_MISSING guard missing"
[ -n "${EXTR:-}" ] || fail "ATTACHMENT_RESTORE_FAILED guard missing"
[ -n "${VOLM:-}" ] || fail "ATTACHMENT_VOLUME_UNVERIFIED guard missing"
[ "$MISS" -lt "$OKL" ] || fail "archive-missing guard does not precede RESTORE_OK"
[ "$EXTR" -lt "$OKL" ] || fail "extraction guard does not precede RESTORE_OK"
[ "$VOLM" -lt "$OKL" ] || fail "volume guard does not precede RESTORE_OK"
# 3. Each guard must terminate the function, not log-and-continue.
grep -cE '^\s*fail "ATTACHMENT_' <<<"$BODY" | grep -qx '3' || fail "expected 3 fail-closed guards, found $(grep -cE '^\s*fail "ATTACHMENT_' <<<"$BODY")"
# 4. A missing archive must be detected by -s, not assumed.
grep -qE '\[ ! -s "\$FILES" \]|\[ ! -s "\$\{?FILES' <<<"$BODY" || grep -qE '\[ ! -f "\$FILES" \]' <<<"$BODY" || fail "archive presence/size test missing"
# 5. Distroless application containers must not be asked to provide a shell or tar.
if grep -qE 'compose exec -T app sh|compose exec app sh' "$SRC"; then
  fail "application shell dependency remains in the backup/restore path"
fi
grep -q 'readonly FILES_HELPER_IMAGE=.*busybox:1.38.0-musl@sha256:' "$SRC" || fail "pinned BusyBox helper digest missing"
grep -q 'docker inspect --format .*var/lib/opscore/files' "$SRC" || fail "named files volume is not derived from the live app mount"
grep -q 'docker run --rm' "$SRC" || fail "isolated helper container invocation missing"
grep -q -- '--network none --read-only --cap-drop ALL' "$SRC" || fail "helper container hardening options missing"
grep -Fq 'MOUNT="${MOUNT},readonly"' "$SRC" || fail "backup helper volume mount is not read-only"
grep -q 'files_helper_run "\$VOLUME" stdout' "$SRC" || fail "backup does not stream the named volume through the helper"
grep -q 'files_helper_run "\$FILES_VOLUME" stdin' "$SRC" || fail "restore does not extract through the named-volume helper"
echo "PASS self-hosted restore attachment gate (9 invariants)"
