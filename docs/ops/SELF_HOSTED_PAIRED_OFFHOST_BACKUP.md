# Paired self-hosted off-host backup and restore

**Scope:** one-command self-hosted maintenance path. This is not a hosted Neon/Vercel production mutation, nor proof that any customer storage provider has been qualified.

## What is backed up

`./install.sh --backup` stops the app and optional webhook worker, streams a PostgreSQL custom-format dump into the paired backup builder, snapshots the active attachment generation from the named file volume, and creates one AES-256-GCM artifact with schema:

`opscore.self-hosted-backup-bundle.v1`

The external uploader receives that complete encrypted bundle. It does not receive a standalone database dump in this path. The artifact is published to the host's `backend/backups` directory only after the configured upload, object metadata checks, and full remote byte readback succeed. When no S3 destination is configured, the existing local-only backup mode remains available and reports `LOCAL_PAIRED_BUNDLE_ONLY`.

### Plaintext scratch-storage boundary

The bundle builder temporarily stages the PostgreSQL dump and authenticated plaintext verification/restore stream inside a private workspace. Workspace directories are mode `0700`, files are mode `0600`, normal completion removes the workspace, and the next backup/restore invocation reaps workspaces whose recorded process identity is no longer alive. Ambiguous workspaces without a complete owner record are retained for a one-hour grace period before orphan cleanup.

This lifecycle is cleanup protection, **not application-level encryption at rest for scratch plaintext**. The Docker maintenance container is run with `--rm`, but abrupt host power loss or daemon failure is not a substitute for encrypted host storage. Operators handling sensitive or regulated data must place the Docker data root / host storage on an encrypted filesystem and restrict host-administrator access. Setting `OPSC_BACKUP_TMP_DIR` changes the workspace location; it does not encrypt that location. Do not claim scratch-at-rest encryption from the AES-256-GCM protection of the final published artifact.

## Configure an S3-compatible destination

The S3 transport runs only in the one-shot `backup-tools` maintenance image. The normal app, migration, and webhook-worker image targets do not contain rclone and do not receive the off-host credentials.

Set these variables in the protected `backend/.env.self-hosted` file. Do not commit this file.

| Variable | Requirement |
|---|---|
| `OPSC_OFFHOST_BACKUP_REQUIRED` | Set `true` to require an external upload; otherwise empty S3 configuration preserves local-only behavior |
| `OPSC_OFFHOST_S3_PROVIDER` | Explicit rclone S3 provider name supported by the target |
| `OPSC_OFFHOST_S3_BUCKET` | Pre-created bucket with Object Lock enabled |
| `OPSC_OFFHOST_S3_ENDPOINT` | Required HTTPS endpoint for non-AWS providers |
| `OPSC_OFFHOST_S3_REGION` | Provider signing region |
| `OPSC_OFFHOST_S3_PREFIX` | Optional object prefix (default `opscore`) |
| `OPSC_OFFHOST_S3_RETENTION_DAYS` | Integer retention from 1 to 3650 days |
| `OPSC_OFFHOST_S3_OBJECT_LOCK_MODE` | `GOVERNANCE` or `COMPLIANCE` |
| `OPSC_OFFHOST_S3_ACCESS_KEY_ID` | Dedicated static writer key (when not using AWS environment auth) |
| `OPSC_OFFHOST_S3_SECRET_ACCESS_KEY` | Paired dedicated static writer secret |
| `OPSC_OFFHOST_S3_SESSION_TOKEN` | Optional temporary session token with a static key pair |
| `OPSC_OFFHOST_S3_USE_ENV_AUTH` | AWS environment credential-chain mode only; keep static OPSC key fields empty |
| `OPSC_OFFHOST_S3_COMPLIANCE_CONFIRM` | Required exact acknowledgement before selecting irreversible COMPLIANCE retention |

Example for a provider with an HTTPS S3-compatible endpoint (illustrative endpoint and bucket; not real credentials):

```dotenv
OPSC_OFFHOST_BACKUP_REQUIRED=true
OPSC_OFFHOST_S3_PROVIDER=Other
OPSC_OFFHOST_S3_ENDPOINT=https://objects.example.invalid
OPSC_OFFHOST_S3_REGION=auto
OPSC_OFFHOST_S3_BUCKET=opscore-backups
OPSC_OFFHOST_S3_PREFIX=opscore/production
OPSC_OFFHOST_S3_RETENTION_DAYS=90
OPSC_OFFHOST_S3_OBJECT_LOCK_MODE=GOVERNANCE
OPSC_OFFHOST_S3_ACCESS_KEY_ID=<dedicated-writer-access-key>
OPSC_OFFHOST_S3_SECRET_ACCESS_KEY=<dedicated-writer-secret>
```

Before enabling this path, the customer storage administrator must create the bucket with Object Lock enabled, turn versioning on, decide the retention mode with legal/operations approval, and create a least-privilege writer role. The writer must not be granted object deletion, bucket-policy/versioning mutation, Object Lock configuration mutation, or governance-retention bypass. Store the AES-256-GCM encryption key separately from S3 access credentials and preserve an offline recovery copy of `OPSC_BACKUP_ENCRYPTION_KEY`.

`GOVERNANCE` can be bypassed by a privileged identity with the specific bypass permission; do not grant that permission to the writer. `COMPLIANCE` is difficult or impossible to reverse before the deadline and requires the exact acknowledgement value in the environment template.

## Backup and restore commands

```bash
# With off-host settings configured, upload is mandatory whenever any off-host setting is present.
./install.sh --backup

# Restore from a local encrypted paired artifact.
./install.sh --restore backups/FILE.bundle.aesgcm --yes

# Restore from an off-host object. Bucket and key must remain inside the configured
# bucket and prefix; the artifact schema, metadata, Object Lock deadline, SHA-256,
# size, and full remote bytes are checked before the existing paired restore begins.
./install.sh --restore s3://opscore-backups/opscore/production/2026/11/FILE.bundle.aesgcm --yes
```

The remote restore command first downloads into a private maintenance workspace, checks the object metadata and full bytes, then saves the verified encrypted artifact under `backend/backups`. Only then does the existing restore pipeline stop writers, create a pre-restore paired bundle, authenticate/decrypt the input, stage PostgreSQL and attachment generations, switch both resources, run the application health gate, and finalize the recovery journal. If the remote download or verification fails, the database and attachment restore is not started.

## Qualification boundary

The dedicated workflow starts `rclone serve s3` on loopback and runs the paired encrypted bundle producer, remote upload, remote download, and paired bundle unpack against that local server. It can prove byte-level S3 protocol behavior and the paired bundle path under that test server. It does **not** prove cloud durability, provider-specific Object Lock/WORM, real bucket versioning, independent-account isolation, off-site failure-domain independence, or customer-controlled recovery.

The external destination remains unqualified until an actual customer-owned provider bucket returns successful Versioning/Object Lock metadata and the full paired artifact is downloaded and restored into an isolated PostgreSQL 18/PostGIS target. The following remain separate P0 requirements: installation and activation of the systemd timers on the customer host; delivery verification for the customer's HTTPS alert endpoint; customer-provider retention/lifecycle evidence; independently controlled encryption-key custody; workload-aware production RPO/RTO measurement; and a documented recovery-site drill.

Do not label a local loopback result as an external-provider PASS or close the commercial off-host recovery item from that result alone. The systemd schedule and alert units in this branch are implementation artifacts until installed, enabled, and observed on the customer host; CI tests of the runner/watchdog do not prove a live timer execution or external notification delivery.


## Scheduled execution, missed-run alerting, and recovery measurements

The optional systemd integration is host-side and uses the same ./install.sh --backup path as the operator command. It does not create a GitHub-hosted schedule or move customer credentials into GitHub Secrets.

### Prerequisites

- The self-hosted stack is installed on a Linux host using systemd, Docker Engine and Docker Compose v2.
- backend/.env.self-hosted contains a validated external S3 destination, OPSC_OFFHOST_BACKUP_REQUIRED=true, a dedicated bucket with Object Lock enabled/versioning, the chosen retention mode, and the backup encryption key.
- The bucket's actual provider-specific behavior must still be qualified by the first real upload/readback; the systemd installer only checks that the required configuration fields are present.
- curl and flock are installed on the host.
- An HTTPS form-webhook endpoint that accepts a URL-encoded text field is available for external alert delivery. The endpoint is not contacted during unit installation.

### Install the units

From the repository root:

```bash
sudo bash deploy/systemd/install-backup-schedule.sh
sudoedit /etc/opscore/backup-schedule.env
```

The installer refuses to configure a commercial schedule unless the local self-hosted environment explicitly requires off-host upload and has provider, bucket, retention and Object Lock mode settings. It installs the units and creates a root-owned, mode-0600 environment file without replacing an existing operator file. It does **not** enable timers or start a backup automatically.

Set OPSC_BACKUP_ALERT_WEBHOOK_URL in /etc/opscore/backup-schedule.env to an HTTPS endpoint that accepts a URL-encoded text field. Keep the file owned by root and mode 0600. If no webhook is configured, the notifier fails explicitly and writes a failure to journald; an external host monitor must alert on the failed alert service itself.

### Perform the first backup and activate timers

```bash
# Run once, observe the actual external upload and remote readback.
sudo systemctl start opscore-backup.service
sudo systemctl status opscore-backup.service

# Only after the one-shot service has completed successfully:
sudo systemctl enable --now opscore-backup.timer opscore-backup-watchdog.timer

# Inspect next/last activations and logs.
systemctl list-timers 'opscore-backup*'
journalctl -u opscore-backup.service -u opscore-backup-watchdog.service -u opscore-backup-alert.service
```

The backup timer runs daily at 02:00 UTC, with up to 15 minutes of randomized delay and Persistent=true so a missed activation is caught up after the host returns. The watchdog runs hourly. It fails when no successful checkpoint exists or when the last successful backup is more than 26 hours old; systemd's OnFailure starts the HTTPS notifier. A scheduled run is considered successful only when the off-host wrapper reports offHostBackup.status=PASS. Local-only backups are rejected by default rather than being counted as external recovery points.

To deliberately run local-only scheduling for a non-commercial development host, an operator may set OPSC_BACKUP_SCHEDULE_REQUIRE_OFFHOST=false in the root-owned schedule environment file. Do not use that exception for a commercial/customer recovery configuration.

### What is measured

The runner atomically records /var/lib/opscore-backup/last-success.env with the last successful completion time, artifact name, byte count, SHA-256, observed execution duration, off-host status, and the time gap from the previous successful completion to the current backup start. A failed run never overwrites the last successful checkpoint.

The paired restore command emits RESTORE_RTO_MILLISECONDS after the database and attachment generation have been switched, the application health gate has passed, and the recovery journal has been finalized. This is the elapsed time in milliseconds for that specific restore execution and environment, from the start of remote download/local restore preparation through service health and restart.

The disposable PostgreSQL 18 loopback S3 acceptance also emits simulatedRtoMilliseconds using a monotonic clock. It measures remote object download, ciphertext verification/decryption, PostgreSQL restore, attachment-generation switch, and recovery-journal finalization. It deliberately excludes application startup and the production health gate; it is CI recovery-path evidence, not a production RTO certification.

**Do not call the observed backup gap a contractual RPO.** It is an operational backup-cadence measurement. A contractual/production RPO still requires a workload-aware recovery drill that measures the last committed business transaction recovered after an incident. Likewise, a single restore duration is not an RTO SLA; repeat the drill at representative customer data sizes and failure modes, and report the measured distribution with the infrastructure and dataset recorded.

### Disable or remove

```bash
sudo systemctl disable --now opscore-backup.timer opscore-backup-watchdog.timer
sudo rm -f /etc/systemd/system/opscore-backup.service /etc/systemd/system/opscore-backup.timer
sudo rm -f /etc/systemd/system/opscore-backup-watchdog.service /etc/systemd/system/opscore-backup-watchdog.timer
sudo rm -f /etc/systemd/system/opscore-backup-alert.service
sudo systemctl daemon-reload
```

This removes scheduling only. It does not delete backup artifacts, customer data, encryption keys, S3 objects, retention locks, or the root-owned configuration file.

## Backblaze B2 real-provider qualification (manual, isolated)

The loopback S3 workflow is not a provider qualification. Create a dedicated private Backblaze B2 bucket with Object Lock enabled and a seven-day GOVERNANCE default-retention policy. Do not reuse a production bucket: the drill writes an Object-Lock GOVERNANCE object with seven-day retention, and this workflow intentionally does not delete it. Use a fresh qualification bucket or allow the isolated prefix to retain the test object until expiry. The workflow checks the provider's versioning status and per-object retention metadata.

Create a GitHub Actions environment named `offhost-b2-qualification` and add these environment secrets: `OPSC_B2_ENDPOINT` (exactly `https://s3.<region>.backblazeb2.com`), `OPSC_B2_REGION` (same region token), `OPSC_B2_BUCKET` (dedicated private bucket), `OPSC_B2_APPLICATION_KEY_ID`, and `OPSC_B2_APPLICATION_KEY`. Never put these values in source files or chat.

Create a standard B2 Application Key restricted to the qualification bucket and, where supported, the `opscore/qualification` prefix. Grant `listAllBucketNames`, `readBuckets`, `readBucketRetentions`, `listFiles`, `readFiles`, `writeFiles`, `readFileRetentions`, and `writeFileRetentions`. These cover bucket/versioning inspection, object listing/download/upload, and Object Lock retention read/write. Do not use the account master key; do not grant `deleteFiles`, `bypassGovernance`, or `writeBucketRetentions` to the qualification identity (bucket-level lock is configured in the console).

After the environment secrets are saved, manually dispatch the existing **Self-hosted Docker acceptance** workflow from branch `feat/self-hosted-backup-schedule-alerting-20261201` (or the dependent disaster-recovery branch `chore/disaster-recovery-acceptance-20261201` when qualifying its merged candidate). The dedicated job uses two separate PostgreSQL 18/PostGIS 3.7 services: one source and one restore target. It creates a controlled paired database+attachment bundle, encrypts it, uploads to the real B2 endpoint, checks bucket versioning and Object Lock/retain-until metadata, downloads and byte-compares the artifact, restores PostgreSQL into the separate target, checks the restored rows and PostGIS SRID, verifies attachment generation, and finalizes the restore journal. The evidence JSON is retained as a workflow artifact.

The job reports `EXTERNAL_PROVIDER` only when all real provider operations and isolated restore assertions pass. It does not measure production RPO/RTO, prove independent-account administration, qualify scheduled backup alerting, or replace a customer recovery-site drill.
