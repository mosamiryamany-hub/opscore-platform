# Team 02 — Production, DevOps, Security & DR Closure Evidence

Date: 2026-12-18  
Scope: Neon / Vercel / Backblaze B2 / Production / DevOps / DR / Security  
Base: `1dbfc51e7d29fe8fa39234b999999197894c8ed9` (GitHub PR base SHA observed when the first documentation PR was opened). **Rebased on current main `7b54ef6370b865e7839626ae94cd0f154e57dd90` (2026-12-18).**

## Executive result

**BLOCKED — production and DR closure are not certified.** This report records read-only inspection only. No production deploy, production SQL/DDL, B2 write, restore, branch/snapshot deletion, secret retrieval, credential rotation, or protected-setting change was performed.

## Vercel Production

- Project: `opscore-platform` (`prj_55IixPihXfnI6YSlkmTC0Vh0sV3J`)
- Latest production deployment observed (re-read 2026-12-18): `dpl_nHjdG6CRcUNfzXtbXPnBADnawEhX`
- State: `READY`; branch: `main`; source SHA: `1dbfc51e7d29fe8fa39234b999999197894c8ed9`
- Earlier deployments in the same read: `dpl_7AxBaq4DqBxBVr4qsweQBMP5Ci5h` (sha `9acf609578270f6f8f0c96fb3e418f36d411ef07`), `dpl_xPjtH3c7T3MX2qk27dYPSX4aF9EQ` (sha `bf2116cf7f79e84e5de787f851e0e4292135b470`).
- Current main `7b54ef6370b865e7839626ae94cd0f154e57dd90` is ahead of the latest production deployment source; the deployed release is NOT verified against current main.
- Alias: `opscore-platform.vercel.app`; production domain verified.
- This deployment SHA differs from both the initially supplied SHA `0a1388b89230fd6e6c57925b6ecd7718e771b8b0` and the GitHub PR base SHA above. Re-read main before release approval.
- Release/attestation environment-variable names exist, but values were not decrypted. Variable presence does not prove release verification, signature validity, or Cosign verification.
- Available public endpoint probe could not retrieve `/api/health` or `/api/verify/release`; both remain UNVERIFIED.

## GitHub workflow evidence for supplied SHA

- `OpsCore Disaster Recovery Operational Acceptance`: completed successfully, but checksum-pinned rclone installation and paired-bundle Backblaze B2 upload/remote-readback/restore steps were **SKIPPED**.
- `OpsCore Closure Security and Observability Gates`: completed successfully for its named gate set.
- `vercel-deploy`: conclusion **CANCELLED**.
- Combined commit status returned no status entries.
- A passing DR workflow with B2 steps skipped is not B2 evidence.

## Neon Production — read-only findings

- Project `opscore-production` (`summer-leaf-18448271`), PostgreSQL 18.
- Primary branch `main` (`br-proud-salad-bcshhdap`); logical size 92,348,416 bytes.
- Configured history retention: 21,600 seconds (6 hours).
- Existing acceptance/restore branches were preserved, including `opscore-current-schema-pitr-acceptance-20261218`, `opscore-pitr-restore-acceptance-20261217`, `opscore-preview-acceptance-final-20261214`, `opscore-final-migration-rehearsal-20261217`, and `opscore-pre-088-098-backup-20261217`.
- Snapshot inventory returned one manual snapshot: `snap-wandering-leaf-bc7zvikb`, created 2026-12-10T07:05:11Z, LSN `0/1932BCC0`.
- Automatic snapshot schedule for production main is empty.
- Neon object storage is enabled, but bucket inventory is empty.
- The current-schema acceptance branch is READY but reports zero compute time and zero writes. Its catalog tree matches main; this is not an independent PITR restore or application-data integrity proof.

No SQL/DDL, snapshot creation, restore, branch mutation, or deletion was performed.

## Backblaze B2

The DR workflow explicitly skipped B2 qualification. No direct Backblaze B2 account action was available in this execution context. B2 credentials/bucket policy, upload, remote readback, SHA-256 equality, and independent restore are **NOT VERIFIED**. No write was attempted.

## Security and observability

- Vercel custom firewall: not configured; platform default applies.
- Password protection, SSO protection, and trusted-IP protection: disabled.
- Web Analytics: not enabled.
- Aggregated runtime error query returned one `auth.login.failed` event (`INVALID_CREDENTIALS`, count 1). This alone is not evidence of compromise.
- Individual runtime-log query was rejected because the plan does not retain the requested time range; no clean-log assertion is made.

## RPO / RTO

**NOT MEASURED.** No timed, isolated, end-to-end backup-and-restore exercise completed. Do not infer RPO from configured history retention or RTO from a READY branch.

## Owner approvals and missing evidence

1. Confirm the exact current `main` SHA and approve deployment only for the reviewed release candidate.
2. Explicitly approve protected Production deployment/promotion and post-deploy health, release-signature, and Cosign verification.
3. Enable the approved Backblaze B2 integration or configure credentials directly in the secret manager (never Git/chat), then approve controlled B2 upload, remote readback, checksum validation, and isolated restore.
4. Approve the isolated PITR restore target and window; production main must remain untouched.
5. Approve production-safe application and attachment integrity checks and record measured RPO/RTO.
6. Decide whether stronger firewall, SSO/trusted-IP, and observability controls are required by the threat model; changes require owner approval.
7. Retain immutable workflow artifacts, restore logs, checksums, and evidence manifests.

## Closure decision

Do not mark Team 02 closed until the approved exact SHA is deployed; health and release verification pass; signature and Cosign proof validate; B2 upload/readback/SHA-256/independent restore pass; independent PITR and data/attachment integrity pass; and measured RPO/RTO plus retention, alerting, and restore-failure evidence are recorded.

Documentation only. No application/backend/mobile code, PR #1133, central ledger, production resources, or protected settings were changed.
