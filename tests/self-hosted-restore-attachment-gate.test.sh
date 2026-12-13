#!/usr/bin/env bash
# Acceptance contract for the encrypted, paired self-hosted recovery path.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
INSTALL="$ROOT/install.sh"
HOOKS="$ROOT/backend/scripts/self-hosted-install-hooks.sh"
LAYOUT="$ROOT/backend/scripts/self-hosted-storage-layout.js"
BUNDLE="$ROOT/backend/scripts/self-hosted-backup-bundle.js"
OFFHOST="$ROOT/backend/scripts/self-hosted-offhost-backup.js"
S3_ADAPTER="$ROOT/backend/scripts/offhost-backup-s3.js"
COMPOSE="$ROOT/backend/docker-compose.self-hosted.yml"
DOCKERFILE="$ROOT/backend/docker/Dockerfile"

for file in "$INSTALL" "$HOOKS" "$LAYOUT" "$BUNDLE" "$OFFHOST" "$S3_ADAPTER" "$COMPOSE" "$DOCKERFILE"; do
  [ -f "$file" ] || { echo "FAIL missing $file"; exit 1; }
done
fail(){ echo "FAIL $1" >&2; exit 1; }

grep -q 'source scripts/self-hosted-install-hooks.sh' "$INSTALL" || fail "installer does not load encrypted recovery hooks"
grep -q 'OPSC_BACKUP_ENCRYPTION_KEY' "$INSTALL" || fail "installer does not validate a dedicated backup key"
grep -q 'OPSC_BACKUP_ENCRYPTION_KEY' "$COMPOSE" || fail "maintenance service does not receive backup key"
grep -q 'profiles: \["maintenance"\]' "$COMPOSE" || fail "backup tools are not isolated behind maintenance profile"
grep -q 'opscore-app-files:/var/lib/opscore/files' "$COMPOSE" || fail "named attachment volume missing"
grep -q '/var/lib/opscore/files/.opscore/active' "$COMPOSE" || fail "app does not use the generation pointer"
grep -q 'self-hosted-storage-layout.js assert-ready' "$DOCKERFILE" || fail "application does not fail closed on an unresolved restore journal"
grep -q 'self-hosted-storage-layout.js assert-ready' "$COMPOSE" || fail "webhook worker does not fail closed on an unresolved restore journal"

# Backup must stop writers, stream pg_dump through the bundle encryptor, and publish
# one authenticated artifact only after the encrypted output is non-empty.
grep -q 'stop_writers "$APP_STATE" "$WORKER_STATE"' "$HOOKS" || fail "backup/restore does not quiesce app and worker"
grep -q 'pg_dump -U postgres -Fc' "$HOOKS" || fail "PostgreSQL custom archive generation missing"
grep -q 'self-hosted-offhost-backup.js pack' "$HOOKS" || fail "backup does not use paired off-host gateway"
grep -q "const BUNDLE_SCRIPT = path.join(__dirname, 'self-hosted-backup-bundle.js')" "$OFFHOST" || fail "off-host gateway does not resolve the paired bundle packer"
grep -q "BUNDLE_SCRIPT, 'pack'" "$OFFHOST" || fail "off-host gateway does not invoke authenticated paired pack command"
grep -q 'uploadEncryptedBackup(bundleFile' "$OFFHOST" || fail "paired bundle is not uploaded through the S3 adapter"
grep -q 'opscore.self-hosted-backup-bundle.v1' "$OFFHOST" || fail "paired artifact schema is not pinned"
grep -q 'fullBundleAuthenticated' "$OFFHOST" || fail "off-host gateway does not require full-bundle authentication attestation"
grep -q 'downloadEncryptedBackup(locator' "$S3_ADAPTER" || fail "paired remote restore download path missing"
grep -q 'OFFHOST_REMOTE_OUTSIDE_CONFIGURED_PREFIX' "$S3_ADAPTER" || grep -q 'OFFHOST_REMOTE_OBJECT_OUTSIDE_CONFIGURED_PREFIX' "$S3_ADAPTER" || fail "remote restore is not restricted to the configured prefix"
grep -q 'AES-256-GCM' "$HOOKS" || fail "backup encryption contract not declared"
grep -q 'BACKUP_BUNDLE_EMPTY' "$HOOKS" || fail "empty recovery artifact is not rejected"

# Restore ordering is critical: authenticate and stage all files + DB first, then
# swap DB, atomically switch the active file-generation symlink, health-check,
# and only then finalize/clear the recovery journal.
RESTORE_BODY="$(sed -n '/^restore() (/,$p' "$HOOKS")"
unpack_line="$(grep -n 'self-hosted-backup-bundle.js unpack' <<< "$RESTORE_BODY" | cut -d: -f1)"
db_swap_line="$(grep -n 'ALTER DATABASE.*RENAME TO.*BACKUP_DB' <<< "$RESTORE_BODY" | cut -d: -f1)"
file_switch_line="$(grep -n 'self-hosted-storage-layout.js switch' <<< "$RESTORE_BODY" | cut -d: -f1)"
health_line="$(grep -nE 'ready_gate|health_gate' <<< "$RESTORE_BODY" | head -n1 | cut -d: -f1)"
finalize_line="$(grep -n 'self-hosted-storage-layout.js finalize' <<< "$RESTORE_BODY" | cut -d: -f1)"
success_line="$(grep -n 'log "RESTORE_OK' <<< "$RESTORE_BODY" | cut -d: -f1)"
for value in "$unpack_line" "$db_swap_line" "$file_switch_line" "$health_line" "$finalize_line" "$success_line"; do
  [ -n "$value" ] || fail "restore phase missing"
done
[ "$unpack_line" -lt "$db_swap_line" ] || fail "bundle was not staged before database swap"
[ "$db_swap_line" -lt "$file_switch_line" ] || fail "files switched before database rename"
[ "$file_switch_line" -lt "$health_line" ] || fail "health gate ran before the paired file switch"
[ "$health_line" -lt "$finalize_line" ] || fail "restore journal finalized before health gate"
[ "$finalize_line" -lt "$success_line" ] || fail "RESTORE_OK emitted before restore finalization"

grep -q 'RESTORE_ROLLBACK_FAILED' "$HOOKS" || fail "rollback failure state is not distinguished"
grep -q 'restore-journal' "$LAYOUT" || grep -q 'JOURNAL_SCHEMA' "$LAYOUT" || fail "durable restore journal missing"
grep -q 'PREPARED' "$LAYOUT" || fail "prepared state missing"
grep -q 'SWITCHED' "$LAYOUT" || fail "switched state missing"
grep -q 'renameSync(temp, active)' "$LAYOUT" || fail "active generation switch is not atomic rename"
grep -q 'BACKUP_FILES_SYMLINK_REJECTED' "$BUNDLE" || fail "archive creation does not reject symbolic links"
grep -q 'BACKUP_BUNDLE_PATH_INVALID' "$BUNDLE" || fail "restore path traversal validation missing"
grep -q 'BACKUP_AUTHENTICATION_FAILED' "$BUNDLE" || grep -q 'setAuthTag' "$BUNDLE" || fail "authenticated decryption contract missing"

if grep -q 'tar -xzf - -C /var/lib/opscore' "$INSTALL" "$HOOKS"; then
  fail "legacy merge-style tar extraction remains in the active installer"
fi

grep -q 'PREPARED|SWITCHED|ROLLING_BACK' "$HOOKS" || fail "recovery command does not accept durable ROLLING_BACK phase"
grep -q 'mark-rollback' "$HOOKS" || fail "rollback intent is not persisted before compensation"
grep -q 'restore_database_rollback' "$HOOKS" || fail "database rollback is not restartable from catalog state"
grep -q 'syncTreeDirectories(staging.directory)' "$BUNDLE" || fail "staged attachment generation is not fsynced before journal publication"
grep -q 'syncDirectory(meta)' "$LAYOUT" || fail "restore journal changes are not directory-fsynced"
grep -q 'removeJournal(root)' "$LAYOUT" || fail "journal commit-point removal is not durable"

# ---------------------------------------------------------------------------
# #564 paired-attachment guarantee, in its encrypted-bundle form.
# A database-only bundle must never be staged, journaled or switched.
# ---------------------------------------------------------------------------
grep -q "BACKUP_BUNDLE_ATTACHMENTS_EMPTY" "$BUNDLE" || fail "parser does not refuse a bundle with zero attachment file entries"
grep -q "ATTACHMENT_ARCHIVE_MISSING" "$BUNDLE" || fail "pack/verify path lost the missing-attachment-archive guard"
grep -q "ATTACHMENT_VOLUME_UNVERIFIED" "$BUNDLE" || fail "staged attachment volume verification guard missing"
grep -q "ATTACHMENT_RESTORE_FAILED" "$HOOKS" || fail "installer no longer fails closed when attachment verification fails"
grep -q "self-hosted-backup-bundle.js attachments-verify" "$HOOKS" || fail "restore path does not run the staged-attachment verifier"

verify_line="$(grep -n 'self-hosted-backup-bundle.js attachments-verify' <<< "$RESTORE_BODY" | cut -d: -f1)"
[ -n "$verify_line" ] || fail "attachment verification is not inside the restore sequence"
[ "$unpack_line" -lt "$verify_line" ] || fail "attachment verification ran before the bundle was staged"
[ "$verify_line" -lt "$db_swap_line" ] || fail "database was renamed before staged attachments were verified"
[ "$verify_line" -lt "$file_switch_line" ] || fail "file generation switched before staged attachments were verified"

node -e "require(process.argv[1]).verifyStagedAttachments" "$BUNDLE" || fail "verifyStagedAttachments is not exported"
bash "$ROOT/tests/self-hosted-tenant-context-key-provisioning.test.sh" || fail "item 80 tenant-context key provisioning regression failed"

echo "PASS self-hosted encrypted paired recovery contract"
