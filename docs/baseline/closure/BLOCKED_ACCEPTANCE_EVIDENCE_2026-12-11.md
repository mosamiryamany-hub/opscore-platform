# Blocked acceptance evidence — 2026-12-11

## Tested source and boundary

- Base `main`: `ef5eec5f529afb4096a5b95baf8b0e23f9560b2c`.
- PR head: `78eca2b8f9559e7eb3fbd6e45db0e2a7581aac80`.
- GitHub PR merge ref tested by Actions: `bb11d5df9b62d0d3f840c546f2185a47a664a4e5`.
- The PR changes documentation only; no application code, migrations, secrets, production data, provider configuration or ledger states are changed.
- These results are disposable GitHub-hosted Linux/Docker/systemd acceptance, not customer-host or production certification.

## Executed acceptance

### Self-hosted Docker runtime

- Workflow run: `48775213826`.
- Job: `149949236762` (`local-runtime-acceptance`), conclusion SUCCESS.
- Script: `tests/self-hosted-local-acceptance.sh`.
- The runner reports Docker Engine 29.4.2 and Compose 5.1.3.
- A fresh isolated Compose project was built from a disposable checkout copy; installer-generated secrets and certificates stayed in the temporary test directory.
- The installer reached `HEALTH_GATE_PASS`; PostgreSQL migration container exited successfully and the app became healthy.
- A real encrypted AES-256-GCM paired database+attachment bundle was created and authenticated. Restore ran into a staging database, switched the database and attachment generation, passed the post-restore health gate, and retained the previous database/generation.
- Measured restore duration: `RESTORE_RTO_MILLISECONDS 21906` (21.906 seconds) for this synthetic test fixture only. This is not an RPO measurement or a customer RTO commitment.
- App container recreation preserved the attachment sentinel in the named volume. A second backup/restore recovered the attachment from the bundle.
- Fault-injection recovery passed at three compensation boundaries: interrupted while the old database was still under its backup name; interrupted after the old DB rename had completed; and interrupted before the first compensating DB rename. Recovery restored the prior DB and attachment generation, cleared the journal, and left no staging/backup DB residue.
- Cleanup passed: disposable containers, volumes and networks were removed.

### Disaster-recovery operational acceptance

- Workflow run: `48775213653`.
- Job: `149949236700` (`operational-acceptance`), conclusion SUCCESS.
- Script: `tests/disaster-recovery-operational-acceptance.sh`.
- The runner verified a real Docker daemon and systemd PID 1; this was not a mocked systemd test.
- Named-volume attachment files survived container recreation with matching SHA-256 hashes.
- PostgreSQL 18 custom-format dump and attachment volume were packed into one authenticated encrypted bundle. Clean restore reproduced the database fixture and attachment hashes.
- Wrong-key and tampered-ciphertext attempts failed closed without changing the active generation or leaving a restore journal.
- systemd backup service, timer/unit verification, last-success checkpoint, stale-checkpoint watchdog, failure alert hook and flock concurrency were exercised. The stale-watchdog failure was intentional fault injection; the local alert test endpoint recorded delivery. This does not prove delivery to a real external destination.
- The recovery contract suite passed 41/41 tests, 0 failures, 0 skips.
- Artifact: `16517619109`, name `opscore-disaster-recovery-acceptance-48775213653-bb11d5df9b62d0d3f840c546f2185a47a664a4e5`, size 3,952 bytes, SHA-256 `bd67118ce395f246595e6511ab73cdeb5f8d3134887d92fd3fa9f22b0f74302c`.
- The Backblaze B2 upload/readback/restore step was SKIPPED because it requires explicit dispatch authorization and configured external credentials. No off-site or WORM proof is claimed.

### CI test evidence

- Workflow run: `48775213539`, source merge ref above.
- `verify`: SUCCESS.
- `digital-twin-postgres-18-postgis-acceptance / isolated-postgres-rls-and-http-acceptance`: SUCCESS.
- `self-hosted-compose-fresh-db-acceptance`: SKIPPED by workflow conditions; do not count as pass.
- Relevant executed backup test suites in `verify`:
  - `backup_encrypted_compat_negative.test.js`: 6/6
  - `backup_postgres_encrypted.test.js`: 7/7
  - `backup-attachment-durability.test.js`: 5/5
  - `backup-integrity-and-limits.test.js`: 8/8
  - `backup-paired-recovery-journal.test.js`: 7/7
  - `backup-restore-atomic.test.js`: 2/2
  - `self-hosted-backup-bundle.test.js`: 15/15
  - `self-hosted-offhost-backup.test.js`: 8/8
  - `scheduled-postgres-backup-workflow.test.js`: 6/6
  - `offhost_backup_s3.test.js`: 18/18
  - `postgres-logical-restore-drill.test.js`: 5/5
  - `production-primary-restore-proof.test.js`: 7/7
- Negative tests explicitly cover empty plaintext, zero-payload/truncated ciphertext, tampered ciphertext, wrong keys, no partial plaintext after failed decrypt, exclusive-create/no-overwrite, temporary-file cleanup, legacy archive decryption with an old key, and mode-0600 files.
- The PostGIS acceptance run is isolated CI PostgreSQL 18/PostGIS, not Neon Preview or Production Neon.

## Item-by-item disposition candidates

The following items have fresh evidence for the exact engineering/test scope described; they may be promoted only after the evidence is rebound to the post-merge main SHA and the ledger row is updated with the run/job/artifact reference:

- 52: reject empty plaintext/ciphertext.
- 55: decrypt a pre-change archive (legacy v1 archive compatibility after key rotation).
- 56: wrong key, tamper and truncation fail closed.
- 57: no orphan temporary files after failed/successful encryption.
- 58: restrictive backup/restore file permissions and symlink rejection.
- 59–63: paired encrypted database+attachment bundle, coordinated restore and rollback behavior; the executed fault-injection cases cover the three tested compensation boundaries.
- 66–67: retain prior generation through restore and verify database/attachment integrity hashes.
- 71: local scheduled backup and watchdog/alert hook; real external channel delivery remains a separate item.
- 76: legacy archive remains decryptable with its prior key after key rotation; wrong rotated-in key fails closed.
- 77: isolated end-to-end recovery drill in Docker/systemd.
- 81: reproducible restore evidence is now recorded in this report and the workflow artifact.
- 82–83: clean CI runner installation and install-to-health path.
- 85: app container recreation preserves attachment data.
- 87: source-level self-hosted network contract test binds PostgreSQL to loopback and keeps the internal Compose network isolated.
- 92: only if the paired PostgreSQL RLS/HTTP acceptance logs confirm pool, signed context and tenant-isolation assertions on this tested source.
- 93: Compose resource/log-rotation contract tests (CPU/memory and log rotation; do not infer disk/connection quotas).
- 94–96: local runtime without hosted control-plane dependency, preflight rejection of hosted control-plane secrets, and pre-start configuration validation.
- 222: isolated PostgreSQL 18/PostGIS acceptance.
- 223–225: fresh self-hosted install, container persistence and restore fault-injection evidence.
- 226: only if the same-run adversarial tenant-isolation output is inspected and confirms the full required matrix.

## Explicitly still blocked / not proven by these runs

- 47: large-data deadlock evidence is not established by this campaign.
- 48: restore preserving full RLS/ACL/ownership state is not established by the synthetic fixture restore.
- 50–51: historical patch review and #497 overlap disposition are not established by runtime acceptance alone.
- 53–54: pg_dump false-success and empty-database archive acceptance need their exact dedicated assertions inspected; do not infer from a generic successful dump.
- 64–65: physical host/power interruption and concurrent writes during backup are not tested here.
- 68–69: off-site backup and immutable/WORM retention require authorized real B2 readback/Object Lock acceptance.
- 70: retention policy needs an explicit end-to-end retention/prune proof; scheduler tests alone do not prove retention lifecycle.
- 72–75: live WAL archive/PITR, separate key custody/escrow and rotation of all retained archives need operational proof.
- 78–80: RPO, customer RTO, disk/network/certificate failure coverage and restore of full business operations are not certified.
- 84, 86, 89, 97–100: host reboot, DB container recovery procedure, full failure matrix, image upgrade/rollback, image-to-commit identity and portability matrix are not established.
- 118–130: real devices, real network interruption, accessibility with physical screen readers, signed Android/iOS release artifacts and measured low-end device acceptance remain external/device gates.
- 179: real external alert delivery remains unproven.
- 205–206: Neon Preview and Production PITR remain skipped/unverified.
- 232, 235, 242: buyer environment, hardware measurements and independent human review remain external gates.

No ledger status is changed by this report alone. Any CLOSED promotion must be tied to a current-main rerun after this documentation PR merges.


## Fresh revalidation on the current PR head

- Current PR head tested: `c4b324f5d75371875db7ce5c17287b9b2285dcda`.
- Self-hosted Docker acceptance run: `48776344876`, job `149953082494`, conclusion SUCCESS.
- This is a fresh rerun on the current PR head (not merely the earlier `78eca2b` run).
- The actual Compose install/restore path emitted repeated `HEALTH_GATE_PASS` results, `RESTORE_RECOVERY=PASS`, and final `PASS: real Compose install, health, pg_dump verification, staged restore, retained rollback DB, and data recovery`.
- The same run emitted `CLEANUP_PASS`: disposable containers, volumes and networks were removed.
- Repeated synthetic fixture restore measurements included `RESTORE_RTO_MILLISECONDS 22489` and `22880`; these remain test-fixture measurements only and are not customer/production RTO commitments.
- The PR-head `verify` job in run `48776344957` completed SUCCESS. The paired PostgreSQL 18/PostGIS jobs in runs `48776344957` and `48776345021` were still in progress when this note was written; no result is inferred for them.
- The `self-hosted-compose-fresh-db-acceptance` job remained SKIPPED by its workflow condition. It is not counted as a pass.
