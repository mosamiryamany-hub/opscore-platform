# Off-host encrypted PostgreSQL backups — S3-compatible

**Implementation status:** adapter and local S3 protocol acceptance are being introduced on an isolated branch. This document is not a production-storage qualification or a recovery-drill certificate.

## What the implementation does

The existing **backend/scripts/backup-postgres-encrypted.js** flow retains its AES-256-GCM encrypted PostgreSQL dump. When an off-host bucket is configured, it:

1. Requires a regular, non-empty encrypted artifact.
2. Uses a temporary, permission-restricted rclone configuration file. Static S3 credentials are passed to the child process environment and are not written into that config file.
3. Requires rclone v1.76.1 or later.
4. Checks that bucket versioning is Enabled.
5. Uploads the already-encrypted artifact to a unique object key with the selected per-object S3 Object Lock mode and retention period.
6. Reads the object's metadata back and requires the SHA-256 metadata, artifact schema, Object Lock mode, and a sufficiently distant retention deadline.
7. Runs rclone check --download against the local artifact's parent directory and the remote object's parent prefix, with a root-level include filter for the exact artifact basename. This reads the remote content and compares it with the local encrypted bytes without making a second full local copy.
8. Re-hashes and re-stats the local artifact to detect a change during the transfer.
9. Only after all of the above succeeds does the existing local-retention cleanup run.

If off-host configuration is absent, the existing local backup path remains available and the result explicitly includes offHostBackup.status=NOT_CONFIGURED and qualification=LOCAL_BACKUP_ONLY. If any off-host settings are supplied, or OPSC_OFFHOST_BACKUP_REQUIRED is enabled, an incomplete or failed configuration fails the backup command; it is not silently downgraded to local-only success.

The adapter does not create production buckets. This is intentional: the bucket must be provisioned with Object Lock enabled before use. The backup identity must not have bucket-administration, object-delete, or governance-bypass permissions.

## Current integration boundary: standalone PostgreSQL and paired database+attachments bundle

There are two distinct backup entry points and they must not be conflated:

1. `backend/scripts/backup-postgres-encrypted.js` uploads the standalone encrypted PostgreSQL archive.
2. `backend/scripts/self-hosted-offhost-backup.js pack` builds the authenticated `opscore.self-hosted-backup-bundle.v1` artifact from the PostgreSQL dump and the active attachments generation, then calls `uploadEncryptedBackup(bundleFile, { schemaVersion: BUNDLE_SCHEMA })` when off-host upload is configured. It publishes the local artifact only after remote metadata/retention checks and full byte-for-byte readback succeed. The matching `download` command uses the paired schema and verifies the remote artifact before the restore pipeline starts.

The paired path is also exposed through the buyer maintenance command `./install.sh --backup` and remote restore path documented in `docs/SELF_HOSTED_PAIRED_OFFHOST_BACKUP.md`. Its local protocol is exercised by the paired-offhost acceptance workflow. This is implementation and local S3 protocol evidence; it is not a real cloud-provider paired-bundle qualification.

**Current external-provider status:** the latest recorded live paired-B2 probe failed before upload at the provider versioning read with HTTP 403 `InvalidAccessKeyId` (workflow run `48971596528`). No paired bundle was written by that run. Do not infer successful remote upload, Object Lock, or remote restore from the local protocol test or the older standalone PostgreSQL B2 archive.

The remaining acceptance is to restore valid owner-controlled credentials for the designated test bucket, authorize exactly one paired-bundle write through the manual workflow gate, and verify provider versioning/Object Lock metadata, full object readback, decrypt, PostgreSQL restore and attachment restore in a disposable target. The test must not use customer or Production data.

## Required bucket and identity preparation

Provision the destination in an independently administered account or failure domain. Do not use the same database provider's credentials or control plane as the only copy.

Before enabling the backup job, the storage administrator must:

- Create the bucket with Object Lock enabled.
- Enable bucket versioning and verify that the status is Enabled.
- Decide an approved retention period and select GOVERNANCE or COMPLIANCE.
- Apply an independent lifecycle/retention policy and alerting that do not shorten the per-object retention applied by this uploader.
- Create a dedicated least-privilege writer identity.
- Keep the AES-256-GCM backup encryption key under independent custody from the S3 access credentials.

The writer needs the provider-equivalent permissions for bucket-versioning inspection, object upload, object metadata/retention readback, object listing/stat, and object download/readback. It must not receive DeleteObject, bucket-policy, bucket-versioning mutation, Object Lock configuration mutation, or BypassGovernanceRetention permissions. Some S3-compatible providers expose different IAM action names; qualify the exact policy against that provider before use.

GOVERNANCE retention can be bypassed by an identity with the relevant bypass permission. The intended writer role must not have it. COMPLIANCE retention is deliberately harder to reverse and can make deletion impossible until the deadline. Enabling it requires the explicit acknowledgement OPSC_OFFHOST_S3_COMPLIANCE_CONFIRM=I_UNDERSTAND_COMPLIANCE_RETENTION_IS_IRREVERSIBLE. Select it only after legal and operational approval.

## Runtime configuration

Install the pinned transfer client on the machine or isolated backup runner that executes the backup script. It is intentionally not injected into the application web image.

```bash
RCLONE_INSTALL_DIR="$HOME/.local/bin" bash backend/scripts/install-rclone.sh
export PATH="$HOME/.local/bin:$PATH"
export OPSC_RCLONE_BIN="$HOME/.local/bin/rclone"
```

The installer supports Linux AMD64 and ARM64, downloads rclone v1.76.1, verifies the architecture-specific SHA-256 digest, and checks the installed version. The upstream rclone release changelog identifies v1.76.1 as released on 9 December 2026 and lists security fixes including the Go 1.27.5 standard-library updates. See the [rclone changelog](https://rclone.org/changelog/) and [release assets](https://github.com/rclone/rclone/releases).

Configure these variables in the secret manager of the backup runner. Never commit secret values.

| Variable | Required | Purpose |
|---|---:|---|
| OPSC_OFFHOST_S3_BUCKET | Yes | Pre-created Object-Lock-enabled bucket |
| OPSC_OFFHOST_S3_PROVIDER | Yes for production | AWS or an rclone S3 provider supported by the destination |
| OPSC_OFFHOST_S3_ENDPOINT | For non-AWS | HTTPS endpoint for the S3-compatible service |
| OPSC_OFFHOST_S3_REGION | Provider-dependent | Signing region; configure auto only where the provider requires it |
| OPSC_OFFHOST_S3_PREFIX | No | Safe object-key prefix; defaults to opscore |
| OPSC_OFFHOST_S3_RETENTION_DAYS | Yes | Integer from 1 to 3650 |
| OPSC_OFFHOST_S3_OBJECT_LOCK_MODE | Yes | GOVERNANCE or COMPLIANCE |
| OPSC_OFFHOST_S3_COMPLIANCE_CONFIRM | For COMPLIANCE | Exact irreversible-retention acknowledgement shown above |
| OPSC_OFFHOST_S3_ACCESS_KEY_ID | Static-key mode | Dedicated writer access key |
| OPSC_OFFHOST_S3_SECRET_ACCESS_KEY | Static-key mode | Dedicated writer secret |
| OPSC_OFFHOST_S3_SESSION_TOKEN | Optional | Short-lived S3 session token when provided with a static key pair |
| OPSC_OFFHOST_S3_USE_ENV_AUTH | No | Set true only for AWS credential-chain / short-lived role authentication |
| OPSC_OFFHOST_S3_FORCE_PATH_STYLE | No | Override provider path-style behavior when required |
| OPSC_OFFHOST_S3_SET_OBJECT_LOCK_AFTER_UPLOAD | No | Set true only when the provider requires the separate retention API after upload |
| OPSC_OFFHOST_BACKUP_REQUIRED | No | Set true to make off-host upload mandatory; absent configuration then fails closed |
| OPSC_RCLONE_BIN | No | Absolute path to the pinned rclone binary |

For AWS workload identity, prefer short-lived role credentials and OPSC_OFFHOST_S3_USE_ENV_AUTH=true. Do not set static OPSC_OFFHOST_S3 key fields at the same time. For other S3-compatible providers, use a dedicated static key pair or a provider-supported credential chain. Endpoint URLs must use HTTPS in non-test runs.

Example configuration (illustrative values only; no credentials):

```dotenv
OPSC_OFFHOST_BACKUP_REQUIRED=true
OPSC_OFFHOST_S3_PROVIDER=Other
OPSC_OFFHOST_S3_ENDPOINT=https://s3.example.invalid
OPSC_OFFHOST_S3_REGION=auto
OPSC_OFFHOST_S3_BUCKET=opscore-backups
OPSC_OFFHOST_S3_PREFIX=opscore/production
OPSC_OFFHOST_S3_RETENTION_DAYS=90
OPSC_OFFHOST_S3_OBJECT_LOCK_MODE=GOVERNANCE
```

Run the existing encrypted PostgreSQL backup command in the same secured environment:

```bash
cd backend
OPSC_OFFHOST_BACKUP_REQUIRED=true node scripts/backup-postgres-encrypted.js
```

A successful JSON result must contain offHostBackup.status=PASS, remoteReadback=PASS, versioning=ENABLED, a verified objectLock mode, and a retainUntil timestamp. Do not interpret a local-only result as an off-host backup.

## What the current tests prove — and do not prove

The adapter unit tests exercise config rejection, key hygiene, path safety, rclone version gating, lock-metadata checks, and failure before readback when retention evidence is absent.

The protocol acceptance workflow starts rclone serve s3 on loopback and performs a real S3 API upload followed by full remote byte readback. That server is explicitly an experimental test server. The local run deliberately disables the production versioning/Object Lock requirements and reports LOCAL_S3_PROTOCOL_ONLY; it does not prove external durability, bucket versioning, WORM behavior, provider compatibility, or independent-account isolation. See the [rclone S3 server limitations and status](https://rclone.org/commands/rclone_serve_s3/).

The production adapter uses the documented rclone S3 flags for Object Lock and a filtered, directory-to-directory rclone check --download for full content comparison. See [rclone S3 Object Lock options](https://rclone.org/s3/) and [rclone check](https://rclone.org/commands/rclone_check/).

## Remaining P0 qualification before commercial closure

This implementation is the off-host upload/readback workstream, not closure of the complete disaster-recovery control.

The following evidence is still required from a real customer-controlled destination:

1. A bucket identity, provider, endpoint/region, account owner, and independent failure-domain record.
2. A successful real-provider run proving bucket versioning, per-object Object Lock metadata, retained-until date, and full remote readback.
3. A separate restore destination and a documented restore operator identity/key-custody path.
4. A full restore of an off-host object into an isolated PostgreSQL 18/PostGIS target, followed by application/migration/tenant-integrity checks.
5. Measured backup/restore duration, achieved RPO/RTO, alerting on missed backups, and an operational retention/expiry review.
6. A scheduled execution mechanism with alerting and tested failure/retry behavior.

No provider account, destination bucket, secret, restore target, schedule, RPO/RTO, or external recovery drill is provisioned by this code change. Until those are evidenced, keep the commercial P0 off-host recovery item open.
