# OpsCore Unified Closure Certificate — 2026-12-28

## Certificate scope and immutable release identity

- Repository: `mosamiryamany-hub/opscore-platform`
- Reference branch: `main`
- Certified source candidate: `cd64a030e7f94e55d675006cbc82966910131e44`
- Production deployment: `dpl_13s3m29uG6r1H9SfPmkyJuczh8n2`
- Production release verification: `/api/verify/release = PASS`
- Production health: `/api/health = 200 healthy`
- The certificate is documentation-only. It does not change application code, database state, secrets, permissions, domains, or the deployed release.

## Executive determination

The production domain was directly measured and returned the release identity above. The production B2 backup-and-restore workflow completed successfully under the protected `production-backup` environment. Its run artifact could not be downloaded for content inspection (GitHub artifact storage returned HTTP 401), so the workflow's successful result and embedded PASS assertion are recorded as execution evidence, not as independently inspected artifact evidence.

SonarCloud analysis for the same source revision reported a green Quality Gate. Overall project coverage was 4.6%; the configured 80% condition applied to new code and was not evaluated because `new_lines_to_cover=0`. No claim of 80% overall coverage is made.

## Evidence register

### Production domain — directly measured (reported measurements)

- DNS: `opscore-platform.vercel.app` resolved to Vercel addresses `64.29.17.131` and `216.198.79.131`.
- TLS: TLS 1.3; Google Trust Services certificate reported valid through 2027-01-29.
- Root path: HTTP 200.
- `/api/health`: HTTP 200, healthy, version `0.11.62`, engine `postgres`.
- `/api/verify/release`: HTTP 200, `status=PASS`; `sourceCommit` matched the certified SHA; deployment ID matched `dpl_13s3m29uG6r1H9SfPmkyJuczh8n2`; CI pipeline ID `52204170080` and CI commit SHA matched.
- Vercel project/domain API metadata remained inaccessible to the connected token (403 SAML scope restriction). The live-domain measurements establish serving identity; the dashboard alias inventory is not independently certified here.
- Behavioral acceptance evidence was collected on staged candidate `dpl_22mZ3JS9E5HyawCmHbqqXyqxqY78`, then that same-commit candidate was promoted to the production deployment above. The evidence binding explicitly reported `configuredProbeMatchesCurrent=false`; this distinction is retained.

### Backblaze B2 — workflow execution succeeded; artifact inspection outstanding

- Existing B2 account authorization returned HTTP 200; account ID `70d98d375c96`, endpoint `api005`.
- Four private buckets were enumerated. Existing encrypted PostgreSQL dumps and paired-backup bundles were observed.
- Repository variable `OPSC_BACKUP_AUTORUN_ENABLED=true` was created on 2026-12-28 at 02:46:37Z.
- Production workflow dispatch: run `52211958063` (run number 78), on `main` at the certified SHA; protected `production-backup` environment approval returned HTTP 200; run completed successfully from 02:46:38Z to 02:49:15Z.
- Workflow steps reported successful completion of encrypted PostgreSQL 18 backup/local decrypt/restore validation and immutable Governance-retention upload/read-back/decrypt/validation.
- Artifact: `opscore-scheduled-postgres-backup-52211958063-cd64a030e7f94e55d675006cbc82966910131e44` (870 bytes).
- Artifact download returned HTTP 401 `InvalidAuthenticationInfo`; the JSON payload was not independently read. Therefore `restoreDrill=PASS` is supported by the successful workflow and its PASS assertion, but remains pending direct artifact-content verification.
- Daily schedule is enabled for 02:40 UTC. The protected environment requires human approval for each scheduled production run; an unapproved run can delay the next successful backup.
- RPO/RTO had been emitted as `NOT_CERTIFIED` by the workflow before this proposal. No measured RPO/RTO is claimed.

### SonarCloud — green gate; coverage accurately qualified

- Analysis: `d1375a42…`, revision `cd64a030e7f94e55d675006cbc82966910131e44`, project version `0.11.63`.
- Quality Gate: `OK` / Green.
- Overall coverage: 4.6% (44,356 coverable lines; 42,695 uncovered; 110,601 ncloc).
- New-code coverage condition: threshold `new_coverage LT 80`; it was not evaluated because `new_lines_to_cover=0`.
- This certificate does not state or imply 80% overall coverage.

## Proposed formal disaster-recovery objectives — owner ratification required

The following conservative baseline is proposed for the B2 backup-based recovery path:

- **RPO: no more than 24 hours.** Measure data-loss exposure from the timestamp of the latest successfully uploaded, read-back-verified, decryptable backup to the recovery point selected during a restore.
- **RTO: no more than 8 hours.** Measure elapsed time from an authorized disaster declaration/recovery start to completion of restore, integrity checks, tenant/RLS validation, and service-readiness verification.

These are proposed service objectives, not measured achievements and not yet certified. They become formally adopted only after explicit owner approval of this PR (or a documented change to the values). The current human approval gate on every scheduled production backup is a dependency: monitor backup age, alert before the 24-hour RPO boundary, escalate missed approvals, and record any objective breach. A successful workflow lasting approximately 2m37s is not an RTO measurement.

Before marking the objectives as achieved, run and time at least one end-to-end recovery drill against the immutable B2 object, capture the exact artifact JSON, validate restored data and tenant isolation, and record measured RPO and RTO. Prefer repeated drills before claiming sustained compliance.

## Explicit remaining evidence/actions

1. Re-run `opsc-b2-credentials-acceptance` or the equivalent protected artifact-verification path so the backup/restore artifact can be downloaded and inspected; retain its checksum and parsed PASS fields.
2. Perform a timed end-to-end B2 recovery drill and record measured RPO/RTO against the proposed 24h/8h objectives.
3. Confirm the human approval/alerting process prevents the daily schedule from silently exceeding the RPO objective.
4. Rotate any credentials previously exposed in chat, using the owning provider consoles; never include secret values in this certificate.
5. Buyer-owned residuals remain outside engineering source-closure: mobile store/device and commercial release activities, human translation review, licensed map provider, and licensed telephony provider.

## Change-control statement

- This PR is based on the exact current `main` SHA `cd64a030e7f94e55d675006cbc82966910131e44`.
- No direct write to `main`; no merge is performed by this change.
- No production deployment, database migration, backup setting change, secret rotation, permissions change, or domain change is performed by this documentation PR.
- This certificate preserves the distinction between successful execution, independently inspected evidence, proposed objectives, and formally certified outcomes.
