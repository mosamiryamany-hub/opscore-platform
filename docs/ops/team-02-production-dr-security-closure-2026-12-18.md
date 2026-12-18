# Team 02 — Production, DevOps, Security & DR Closure Evidence

Date: 2026-12-18  
Scope: Neon / Vercel / Backblaze B2 / Production / DevOps / DR / Security  
Base commit supplied for this execution: `0a1388b89230fd6e6c57925b6ecd7718e771b8b0`

## Executive result

**Status: BLOCKED — production/DR closure is not certified.**

This report records read-only inspection evidence only. No production deployment, production SQL/DDL, B2 write, restore, branch deletion, credential rotation, or protected-account change was performed.

## Vercel production

- Project: `opscore-platform` (`prj_55IixPihXfnI6YSlkmTC0Vh0sV3J`)
- Team: `team_GNfb9fwzFwm86So7YnL28l3u`
- Latest production deployment returned by Vercel: `dpl_7AxBaq4DqBxBVr4qsweQBMP5Ci5h`
- Deployment state: `READY`
- Deployment branch: `main`
- Deployment source SHA: `9acf609578270f6f8f0c96fb3e418f36d411ef07`
- Deployment aliases include `opscore-platform.vercel.app`.
- Production domain `opscore-platform.vercel.app` is verified.
- The supplied base SHA is `0a1388b89230fd6e6c57925b6ecd7718e771b8b0`; the observed deployment SHA differs. Current-main head must be re-read from GitHub before any release decision. No promotion/deployment was attempted.

### Release verification

Vercel project environment inventory contains release/attestation variable names, including `OPSC_RELEASE_PACKAGE_ATTESTATION_KEY`, `OPSC_RELEASE_PACKAGE_SHA256`, `OPSC_RELEASE_PACKAGE_COMMIT`, `OPSC_RELEASE_VERIFIED`, and related release identity fields. Values were not requested, decrypted, or recorded. Presence of variables is not proof of a valid signature, Cosign verification, or a passing `/api/verify/release` response.

The public endpoint probe through the available browser fetch path could not retrieve `/api/health` or `/api/verify/release`; endpoint health and release verification therefore remain **UNVERIFIED** in this report.

## GitHub workflow evidence for supplied base SHA

Workflow runs associated with the supplied SHA include:
- `OpsCore Disaster Recovery Operational Acceptance` — completed successfully, but the B2-specific rclone installation and paired-bundle upload/readback/restore steps were **SKIPPED**.
- `OpsCore Closure Security and Observability Gates` — completed successfully for its named source-level/DB gate set.
- `vercel-deploy` — completed with conclusion **CANCELLED**.
- Combined commit status response contained no status entries.

A successful workflow with the B2 steps skipped is not B2 backup or restore evidence.

## Neon production read-only inspection

- Project: `opscore-production` (`summer-leaf-18448271`)
- PostgreSQL version: 18
- Primary branch: `main` (`br-proud-salad-bcshhdap`)
- Reported logical size: 92,348,416 bytes
- History retention reported by project: 21,600 seconds (6 hours)
- Existing PITR/acceptance branches were preserved, including:
  - `opscore-current-schema-pitr-acceptance-20261218`
  - `opscore-pitr-restore-acceptance-20261217`
  - `opscore-preview-acceptance-final-20261214`
  - `opscore-final-migration-rehearsal-20261217`
  - `opscore-pre-088-098-backup-20261217`
- Snapshot inventory returned one manual snapshot: `snap-wandering-leaf-bc7zvikb`, created 2026-12-10T07:05:11Z, LSN `0/1932BCC0`.
- Automatic snapshot schedule for production main returned an empty schedule.
- Neon object storage is enabled on the production branch, but the bucket inventory returned empty.
- The 2026-12-18 current-schema acceptance branch is READY and reports zero compute time / zero writes. Its catalog structure matches the main branch at inspection; this is not evidence of an independent point-in-time restore or application-level integrity validation.

No production SQL, DDL, restore, snapshot creation, branch mutation, or deletion was performed.

## Backblaze B2

- The inspected GitHub DR workflow explicitly skipped both B2 qualification steps: checksum-pinned rclone installation and paired-bundle upload/remote readback/restore.
- The inspected Vercel environment inventory did not expose B2 credential names among the filtered backup/storage keys.
- No direct Backblaze B2 account connector/action was available in this execution context.
- Therefore credentials, bucket policy, upload, remote readback, SHA-256 equality, and independent restore are **NOT VERIFIED**. No B2 write was attempted.

## Security and observability

- Vercel custom firewall configuration: not configured; platform default firewall applies.
- Vercel project password protection: disabled.
- Vercel SSO protection: disabled.
- Vercel trusted-IP protection: disabled.
- Vercel Web Analytics: not enabled.
- Aggregated runtime errors over the returned 24-hour query window: one `auth.login.failed` event, `INVALID_CREDENTIALS`, count 1. This is an authentication failure event, not proof of compromise.
- Individual runtime-log query failed because the account plan did not retain the requested window; no clean-log claim is made.

## RPO / RTO

**Not measured.** No timed, isolated end-to-end backup-and-restore exercise completed in this run. Do not infer RPO from Neon history-retention configuration or RTO from a READY branch.

## Required owner approvals / missing evidence

1. Confirm the exact current `main` SHA and authorize a production deployment only after it matches the reviewed release candidate.
2. Explicitly authorize the protected production deployment/promotion and the post-deploy health/release-signature/Cosign verification.
3. Provide/enable the approved Backblaze B2 integration or credentials through the secret manager (never Git/chat), and approve the controlled B2 write + remote readback + isolated restore.
4. Approve the isolated PITR restore test target and test window; keep the production branch untouched.
5. Provide a production-safe way to verify application and attachment integrity and record measured RPO/RTO.
6. Decide whether Vercel firewall, SSO/trusted-IP protection, and analytics/observability controls are required for the production threat model; changes require owner approval.
7. Retain immutable workflow artifacts, restore logs, checksums, and evidence manifests.

## Closure decision

Do **not** mark Team 02 closed until:
- production is on the approved exact SHA;
- `/api/health` and `/api/verify/release` pass on that deployment;
- signature and Cosign proof validate;
- B2 upload, remote readback, SHA-256 verification, and independent restore pass;
- independent PITR restore and data/attachment integrity checks pass;
- measured RPO/RTO and monitoring/retention/failure-alert evidence are recorded.

This branch contains documentation only. It does not change application code, mobile apps, central ledger, production resources, or protected settings.
