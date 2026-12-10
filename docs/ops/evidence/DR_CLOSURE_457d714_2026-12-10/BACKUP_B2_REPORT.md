# Backup and B2 report — SHA `457d714`

## 1. Encrypted backup cycle (executed)

`tests/self-hosted-local-acceptance.sh` (real Compose stack, disposable project `opscore-local-acceptance-dr457d714`):

```
[install] BACKUP_BUNDLE_OK backups/opscore-20261210T065518652274897.bundle.aesgcm (792513 encrypted bytes)
bundleSha256 = d0906bb3cab4dce44b02d1c5e99637b5384c917b369f9988907358635e3e36e5
databaseSha256 = d15fdca195baf25ce0f009fdff4e2a7c6a0136ffebf5f393abf97f310d987b39
files = 1 (24 bytes), fullBundleAuthenticated = true, encryption = AES-256-GCM
```

- **Consistent snapshot:** `pg_dump` custom-format stream inside the authenticated bundle; the app was running during the backup.
- **File/content verification:** bundle manifest records database size/hash, per-file hash, schema version and encryption state; `fullBundleAuthenticated: true` is asserted by the packer.
- **SHA-256:** bundle hash above; independently recomputed by the restore path (pre-restore bundle `799141cc315a2a84cf4bbaacde2b4850359035911cd3f218a055dcd59dd1eb92`).
- **Read-back and validity:** the bundle was re-opened, authenticated, restored into a staging database, switched and health-checked (see DR report).

## 2. Off-host S3 protocol (executed, local only)

`OPSC_RCLONE_BIN=/tmp/bin/rclone node backend/scripts/offhost-s3-local-protocol-acceptance.js`

```
status=PASS, qualification=LOCAL_S3_PROTOCOL_ONLY, remoteReadback=PASS
sha256=cc2eee9d679fe8a705cab1a3018d4848a78ed5f516f100dd270f1d3a33f58c9d (89 bytes)
objectLock=NOT_TESTED, bucketVersioning=NOT_TESTED, externalProviderAcceptance=false
```

This proves the S3 adapter writes and reads back a byte-identical object over the wire (rclone S3 server on loopback). It is **not** Backblaze B2 evidence and says nothing about object lock, versioning or provider retention.

## 3. B2 provider gate — NOT RE-VERIFIED on this SHA

- The stored provider evidence `docs/ops/evidence/b2-acceptance.json` is bound to run `46947927235` / SHA `a5eedfdc…`. It is historical and is **not** evidence for `457d714`.
- `self-hosted-paired-b2-acceptance.yml` and `disaster-recovery-operational-acceptance.yml` both require `workflow_dispatch` input `I_AUTHORIZE_ONE_PAIRED_B2_PROBE_WRITE` / `I_AUTHORIZE_ONE_PAIRED_BUNDLE_WRITE` **and** the `OPSC_BACKUP_B2_*` secrets.
- This session had neither the tokens nor the credentials (`/run/base44/app.env` contains no `OPSC_OFFHOST_S3_*` keys). **No B2 write was attempted.** Versioning, Object Lock (GOVERNANCE/COMPLIANCE) and retention therefore remain unproven for this SHA.

## 4. Failure injection on the backup path (executed)

| Injection | Result |
|---|---|
| Disk full (`tmpfs` 256 KiB) during pack | exit 1, `ENOSPC`, artifact 0 bytes — fail-closed, no valid bundle emitted (`raw/disk-full-injection.log`) |
| Wrong key / tampered ciphertext / truncated bundle | restore refused, active pointer and prior generation preserved (`DR_ACCEPTANCE_PASS wrong-key and checksum/authentication failures preserve active pointer and prior generation`) |
| Interrupted upload | covered by `offhost_backup_integrity_negative.test.js` (136-test backup/DR suite, all pass) |
| Empty database archive | `section4_remaining_closure.test.js` (pass) |
