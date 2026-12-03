# Scheduled encrypted PostgreSQL backup

The workflow `.github/workflows/opscore-scheduled-encrypted-postgres-backup.yml` is designed to run daily at 02:40 UTC from the default `main` branch. A manual run is accepted only from `main` with the exact confirmation input `I_AUTHORIZE_ONE_PRODUCTION_BACKUP`.

## Required GitHub Actions secrets

Create the GitHub Actions environment `production-backup` and restrict its deployment branches to `main`. Configure required reviewers and prevent self-review when supported by the repository plan. Store the following secrets and non-secret environment variables in that environment before enabling the schedule. The scheduled job remains skipped until the explicit opt-in variable is set to `true`:

- `OPSC_BACKUP_DATABASE_URL`: PostgreSQL connection URL for the intended production database. The backup runner enforces PostgreSQL TLS verification (`verify-full`) and uses the system CA trust store.
- `OPSC_BACKUP_ENCRYPTION_KEY`: base64-encoded 32-byte AES-256-GCM key. Store and escrow it independently of the backup bucket; loss of this key makes the encrypted backups unrecoverable.
- `OPSC_BACKUP_B2_APPLICATION_KEY_ID`
- `OPSC_BACKUP_B2_APPLICATION_KEY`
- `OPSC_BACKUP_B2_REGION`
- `OPSC_BACKUP_B2_BUCKET_NAME`
- `OPSC_BACKUP_B2_S3_ENDPOINT_URL`

Also define these non-secret environment variables in `production-backup`:

- `OPSC_BACKUP_AUTORUN_ENABLED`: set to `true` only after all required secrets, expected source identity values, B2 bucket controls and the environment's deployment protections have been checked. Leaving it unset or any value other than the literal `true` keeps cron runs skipped.

- `OPSC_BACKUP_EXPECTED_HOST`: exact hostname of the intended production PostgreSQL endpoint (not a preview/acceptance endpoint).
- `OPSC_BACKUP_EXPECTED_DATABASE`: exact production database name.
- `OPSC_BACKUP_EXPECTED_ROLE`: exact backup role name. It must be a non-superuser role with `BYPASSRLS` so `pg_dump` cannot silently omit rows hidden by row-level security.

Before any dump, the workflow connects with verified TLS and requires an exact match for the endpoint hostname, database name, role, PostgreSQL 18 major version, non-superuser status and `BYPASSRLS`. Missing or mismatched identity data fails closed.

The B2 application key must allow bucket inspection, object writes with Governance retention, object metadata reads, and object readback. The target bucket must have versioning and Object Lock enabled. The workflow fails closed when any required secret or bucket control is missing.

## What each run proves

1. PostgreSQL 18 `pg_dump` creates a custom-format database archive.
2. The existing backup utility encrypts it using AES-256-GCM and verifies a local decrypt plus `pg_restore --list`.
3. The encrypted object is written to B2 with Governance Object Lock for 35 days.
4. The workflow captures the exact returned B2 VersionId, verifies metadata against that version, downloads that same immutable version; compares SHA-256; decrypts the remote bytes; and runs `pg_restore --list` on the decrypted archive.
5. A non-secret evidence artifact records the object key, digest, retention and verification results. No database URL, encryption key, or B2 credential is written to the artifact.

The workflow does not delete remote objects or versions.

## Explicit limits

A successful run proves encrypted archive creation, B2 write, exact VersionId retention metadata, remote byte-for-byte readback of that version, decryption, and archive-list readability. It does **not** by itself prove a full database restore, scheduled Neon PITR, application-level recovery, RPO/RTO, or disaster-recovery certification. A separate isolated full-restore drill and owner-approved production qualification remain required. The workflow's evidence deliberately records these limits rather than marking them certified.
