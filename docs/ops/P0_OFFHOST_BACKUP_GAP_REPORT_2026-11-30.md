# P0 discovery report — independent off-host backup and recovery

**Status:** Report-only; no backup implementation is claimed by this change.
**Repository:** `mosamiryamany-hub/opscore-platform`
**Audit baseline:** `main` at `dae046f7369e6c19888f56987289e2c2649b73a2` (verified against `origin/main` on 2026-11-30).
**PR #581 at inspection:** `472cedc11d3f7a2189f3760eddafe7e57b94a51f`.

## Selected gap

The repository has no proven, scheduled copy of production database backups in a storage account outside the database provider's failure domain, and no tested external retention/read-back/restore path. This leaves recovery dependent on local artifacts or provider-native recovery whose availability is constrained by the configured plan. The gap is operationally critical because encryption and local archive validation alone do not protect against loss of the host/provider/account or establish an external recovery point.

This report addresses **only** independent off-host backup scheduling, retention, and recovery evidence. It does not reimplement encrypted backup format, paired database/attachment backup, atomic restore, or fresh-Compose acceptance from PR #581.

## Evidence at the baseline

1. `backend/scripts/backup-postgres-encrypted.js:106-163` writes to `OPSC_BACKUP_DIR` (default `./data/backups`). It encrypts the local `pg_dump`, decrypts it for verification, runs `pg_restore --list`, and enforces retention by deleting old matching files from that same local directory. It contains no remote object-storage upload, independent destination check, remote checksum/read-back, or off-host retention enforcement. Its success output explicitly warns that `pg_restore --list` is not a full database restore.
2. `.github/workflows/ops-neon-primary-snapshot.yml:3-44` is a manually dispatched Neon snapshot-rotation workflow; it has no `schedule` trigger and operates on Neon snapshots, not an independent external copy.
3. `.github/workflows/ops-primary-restore-proof.yml:3-55` is also manually dispatched. It creates/verifies a Neon restore proof and uploads a small proof JSON as a 30-day Actions artifact. That proof artifact is not an off-host database backup.
4. `docs/verification/PRODUCTION_REMEDIATION_STATUS_2026-11-17.md:31-50` records that, at the time of that inspection, the Neon plan did not permit the requested snapshot schedule and that an independent S3-compatible destination and credentials were not configured. The same document says no external-backup claim was made. `docs/ops/TEST_EVIDENCE_TRACEABILITY.md:108` also classifies Neon primary protection/scheduled backups as plan-limited and not configured. These are dated records, not a fresh live assertion about today's provider configuration.
5. The current workflow inventory has no scheduled S3/R2/off-host database-backup job. The only cron schedule found in the inspected workflow set is for a digital-twin acceptance job, not backup.
6. The open backup-related PRs inspected are #580 (reject empty encrypted PostgreSQL artifacts) and #581 (self-hosted encrypted paired backup/atomic restore). Their scopes do not establish an independent off-host destination or its schedule. PR #581's touched files and fresh-Compose workflow changes were not modified here.

## Why no partial implementation was made

A safe external-backup path must be bound to a real, buyer-controlled storage account in a separate failure domain. The storage identity, authentication method, bucket/container policy, immutability/versioning, retention, encryption-key custody, deletion authority, recovery credentials, and actual restore target all affect whether backups are recoverable and protected from destructive compromise. No provider/account or those operational choices were supplied for this workstream, and the available GitHub integration returned HTTP 403 when asked only for the names of repository Actions secrets/variables; secret values were not queried. Consequently, the presence and suitability of any external-storage credentials could not be verified.

Adding a workflow that merely expects unspecified credentials, writing a local-only uploader, or claiming success from a mock endpoint would not close the production gap and would violate the task's no-placeholder/no-mock constraint. No cloud destination was provisioned or contacted, no production database or credentials were used, and no production deployment or database mutation was performed.

## Verification performed

- Baseline command: `node --test backend/test/backup_postgres_encrypted.test.js` — **5 passed, 0 failed**. These tests cover URL/key validation, AES-256-GCM round-trip/tamper detection, `.pgpass` escaping, and TLS settings. They do **not** test remote upload, external retention, or full restore.
- Baseline GitHub Actions for `main` at the stated SHA: OpsCore CI and Self-hosted Compose acceptance succeeded; a Digital Twin PostgreSQL acceptance run was skipped. None of those results proves an off-host backup.
- Source/workflow inspection found no scheduled off-host backup job. Because no implementation was made, there is no red/green before/after behavior claim; the report intentionally records the existing tests' limited scope instead.

## Closure gates for a future implementation

1. Select and provision an organization-controlled storage account/project independent of Neon and its account-level failure domain; document data residency, access owner, lifecycle, versioning/object-lock semantics, and a retention period based on approved RPO/RTO.
2. Use short-lived, least-privilege workload identity where available; separate upload and retention/deletion authority. Keep encryption and recovery keys outside the repository and the backup destination's ordinary write identity.
3. Schedule direct, TLS-verified, unpooled database dumps, encrypt before upload, and bind each artifact to an independently verified digest and metadata. Never prune the only known-good recovery point when a new backup or remote verification fails.
4. Test failure injection against the actual provider contract: dump failure/truncation, network loss during upload, authentication/permission denial, checksum mismatch, retention policy rejection, and unavailable restore target. Confirm failures page/alert an operator and do not report success.
5. Download a real stored artifact into an isolated disposable database, perform a full restore and application-level integrity checks, record elapsed recovery time and recoverable point age, and retain the exact evidence. Do not infer RPO/RTO from configuration or `pg_restore --list`.
6. Only after those gates pass may the project report an external-backup schedule, retention, or recovery objective as operationally verified.

## Outcome

This is a documented P0 recovery gap, not a code fix. Keep production backup/recovery claims bounded to the evidence actually available. Do not treat this report, a local encrypted file, a Neon snapshot, or a CI test as proof of an independent off-host backup or a production restore drill.
