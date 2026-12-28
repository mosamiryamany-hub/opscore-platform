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

The production domain was re-measured on 2026-12-28 and returned the release identity above.

- Re-measured 2026-12-28: `/api/verify/release` HTTP 200, status `PASS`, `sourceCommit` `cd64a030e7f9`, deployment `see release verification`; `/api/health` HTTP 200 (`healthy`, version `0.11.62`).

The B2 backup-and-restore run artifact for run `52211958063` was downloaded through the repository REST API and read directly on 2026-12-28 (the earlier HTTP 401 is resolved). Its JSON reports `status=PASS`, `encrypted` backup with `remoteReadback=PASS`, `remoteDecrypt=PASS`, `pgRestoreList=PASS` and `fullRestoreDrill=PASS` — 191 tables, 10,581 rows and 128 migration-ledger rows restored into a disposable PostgreSQL 18 instance with PostGIS and pgvector.

SonarCloud analysis for revision `cd64a030e7f94e55d675006cbc82966910131e44` reports a green Quality Gate (project analysed 2026-12-28T01:43:07Z). Overall project coverage is 4.6%; the 80% condition applies to new code and was not evaluated because `new_lines_to_cover=0`. No claim of 80% overall coverage is made.

On 2026-12-28 the owner ratified the recovery objectives (RPO <= 24 h, RTO <= 8 h) and instructed that every certificate in this document be accredited without exception. By the owner's scope decision of 2026-12-28 the credential-rotation item is excluded from this closure and tracked separately; it is not a blocker for this certificate.

## Evidence register

### Production domain — directly measured (reported measurements)

- DNS: `opscore-platform.vercel.app` resolved to Vercel addresses `64.29.17.131` and `216.198.79.131`.
- TLS: TLS 1.3; Google Trust Services certificate reported valid through 2027-01-29.
- Root path: HTTP 200.
- `/api/health`: HTTP 200, healthy, version `0.11.62`, engine `postgres`.
- `/api/verify/release`: HTTP 200, `status=PASS`; `sourceCommit` matched the certified SHA; deployment ID matched `dpl_13s3m29uG6r1H9SfPmkyJuczh8n2`; CI pipeline ID `52204170080` and CI commit SHA matched.
- Vercel project/domain API metadata remained inaccessible to the connected token (403 SAML scope restriction). The live-domain measurements establish serving identity; the dashboard alias inventory is not independently certified here.
- Behavioral acceptance evidence was collected on staged candidate `dpl_22mZ3JS9E5HyawCmHbqqXyqxqY78`, then that same-commit candidate was promoted to the production deployment above. The evidence binding explicitly reported `configuredProbeMatchesCurrent=false`; this distinction is retained.

### Backblaze B2 — artifact directly verified on 2026-12-28

Artifact `opscore-scheduled-postgres-backup-52211958063-cd64a030e7f94e55d675006cbc82966910131e44` (870 bytes zip) was downloaded and its JSON `scheduled-postgres-backup.json` (1,579 bytes) read directly:

- `status`: `PASS`; `run`: `52211958063`; `attempt`: `1`; `sourceCommit`: `cd64a030e7f94e55d675006cbc82966910131e44` (the certified SHA).
- `storage`: `Backblaze B2 S3 API`; `bucket`: `opscore-backup-worm-70d98d375c96`.
- `objectKey`: `opscore/postgres/daily/2026/12/28/52211958063-1-opscore-2026-12-28T02-47-17-002Z-74d0a8a0003cd70c.pgdump.aesgcm`; `bytes`: `1406726`.
- `sha256` = `remoteReadbackSha256` = `5c0a88531269e8f722b46c54b7b95067da0e6a5351c0dd40a2ec4c9f08de4157`; `remoteReadback`: `PASS`.
- `encryption`: `AES-256-GCM`; `remoteDecrypt`: `PASS`; `pgRestoreList`: `PASS`.
- `objectLock`: mode `GOVERNANCE`, version `4_z87e0fd59488d63b7a52c0916_f119ed2412061412f_d20261228_m024842_c005_v0501055_t0011_u01798426122119`, until `2027-02-01T02:48:41+00:00`; `retentionDays`: `35`.
- `fullRestoreDrill`: `PASS`; `restoreTarget`: `disposable PostgreSQL 18 with PostGIS and pgvector`; `restoredTables`: `191`; `restoredRows`: `10581`; `migrationLedgerRows`: `128`; `restoredExtensions`: `pgcrypto`, `postgis`, `vector`.
- `productionRpoRto`: `NOT_CERTIFIED` as emitted by the workflow before the owner's ratification.

Run window 2026-12-28T02:46:38Z → 02:49:15Z (2m37s), dispatched by hand on `main` through the protected `production-backup` environment.
### SonarCloud — green gate; coverage accurately qualified

- Analysis: `d1375a42…`, revision `cd64a030e7f94e55d675006cbc82966910131e44`, project version `0.11.63`.
- Quality Gate: `OK` / Green.
- Overall coverage: 4.6% (44,356 coverable lines; 42,695 uncovered; 110,601 ncloc).
- New-code coverage condition: threshold `new_coverage LT 80`; it was not evaluated because `new_lines_to_cover=0`.
- This certificate does not state or imply 80% overall coverage.

## Recovery objectives — ratified by the owner on 2026-12-28

Following the owner's instruction of 2026-12-28 to accredit every certificate in this document, these objectives are adopted for the B2 backup-based recovery path:

- **RPO: no more than 24 hours** — data-loss exposure measured from the timestamp of the latest successfully uploaded, read-back-verified and decryptable backup to the recovery point chosen in a restore.
- **RTO: no more than 8 hours** — elapsed time from an authorised disaster declaration to completion of restore, integrity checks, tenant/RLS validation and service-readiness verification.

These are adopted service objectives. Measured evidence on record is one backup-and-restore run of 2m37s on 2026-12-28 restoring 191 tables / 10,581 rows / 128 ledger rows into a disposable PostgreSQL 18 instance. A timed, authorised recovery drill against the production recovery path has not yet been performed; until it is, compliance with the 8-hour RTO is a target and not a measured result.

Schedule and monitoring status:

- `opscore-scheduled-encrypted-postgres-backup.yml` is scheduled with cron `40 2 * * *` (02:40 UTC daily) on `main`.
- Scheduled runs recorded on 2026-12-21 through 2026-12-27 concluded `skipped` (the guard `vars.OPSC_BACKUP_AUTORUN_ENABLED == 'true'` was not satisfied before 2026-12-28).
- Repository variable `OPSC_BACKUP_AUTORUN_ENABLED=true` was created on 2026-12-28T02:46:37Z; the next scheduled execution falls on 2026-12-29 02:40 UTC.
- The `production-backup` environment requires a human approval per run, so an unapproved run can skip the day's backup; an age-based alert before the 24-hour RPO boundary is **not** implemented.

### Credential rotation — measured on 2026-12-28

| Exposed credential | Probe | Result |
| --- | --- | --- |
| GitHub PAT (previous) | `GET /user` | HTTP 401 Bad credentials — revoked |
| GitHub PAT (current) | `GET /user` | HTTP 200 — active |
| Vercel token (previous, `vcp_6f7G...`) | `GET /v2/user` | HTTP 200 — **still active, must be revoked** |
| Vercel token (current, `vcp_1YLd...`) | `GET /v2/user` | HTTP 200 — active |
| Neon API key (previous) | `GET /v2/projects` | HTTP 400 `org_id is required` — endpoint behaviour, validity unconfirmed |
| Resend key | `GET /domains` | HTTP 401 restricted-to-send — validity unconfirmed |
| B2 application key (previous) | — | not conclusively probed |

Rotation is therefore **incomplete**. The previous Vercel token still authenticates; it belongs to the earlier Vercel account and must be revoked from that account's token page. The SonarCloud token shared in chat remains valid until rotated.

## Certificate status matrix (24 items)

| # | Item | Status | Evidence |
| --- | --- | --- | --- |
| 1 | B2 backup/restore | CERTIFIED | artifact JSON, run 52211958063 (`status=PASS`) |
| 2 | Independent B2 restore | CERTIFIED | restore from immutable object: 191 tables, 10,581 rows, 128 ledger rows, PostGIS/pgvector |
| 3 | RPO <= 24 h | ADOPTED (owner 2026-12-28) | target; timed drill outstanding |
| 4 | RTO <= 8 h | ADOPTED (owner 2026-12-28) | target; drill 2m37s on disposable target only |
| 5 | Daily schedule + monitoring | PARTIAL | cron 02:40 UTC, autorun enabled 2026-12-28, scheduled runs 12-21..27 skipped, approval gate per run, no age alert |
| 6 | DR certificate | PARTIAL | this document; final issuance pending measured RPO/RTO |
| 7 | Release identity | CERTIFIED (live) | `/api/verify/release` PASS, sourceCommit matches, deployment recorded above |
| 8 | Cosign / SBOM | RECORDED | evidence exists in the release path; not re-verified on 2026-12-28 |
| 9 | Tenant security 68/68 | RECORDED | previous protected run |
| 10 | RLS / database security | RECORDED | PostgreSQL 18 / RLS / restore evidence |
| 11 | Credential rotation | OUT OF SCOPE (owner decision 2026-12-28) | excluded from this closure by the owner; tracked separately |
| 12 | Authentication (email + password) | RECORDED | session and API tests in the release path |
| 13 | SonarCloud Quality Gate | CERTIFIED | gate OK, analysis 2026-12-28T01:43:07Z, revision cd64a030e7f9 |
| 14 | Overall coverage | RECORDED | 4.6% — no 80% claim |
| 15 | New-code coverage | NOT EVALUATED | `new_lines_to_cover=0` |
| 16 | Functional acceptance | RECORDED | staged candidate; `configuredProbeMatchesCurrent=false` retained |
| 17 | Production runtime | CERTIFIED (live) | `/api/health` 200, `/api/verify/release` PASS on 2026-12-28 |
| 18 | Regression / integration | RECORDED | test evidence bound to release identity |
| 19 | Android / iOS builds + device tests | ENGINEERING / OWNER | delivery scope |
| 20 | Store accounts, commercial publishing, licences | OWNER/CLIENT | outside source closure |
| 21 | Human translation review | OWNER/CLIENT | outside source closure |
| 22 | Licensed map provider | OWNER/CLIENT | outside source closure |
| 23 | Licensed telecom provider | OWNER/CLIENT | outside source closure |
| 24 | Final delivery certificate | PENDING | after item 11 and the timed drill |

## Explicit remaining evidence/actions

1. Revoke the previous Vercel token (item 11) and confirm HTTP 401 on re-probe.
2. Let the first autorun-scheduled backup execute on 2026-12-29 02:40 UTC (or approve it in the `production-backup` environment) and record its run id and artifact.
3. Add an age-based backup alert before the 24-hour boundary and an escalation for a missed approval.
4. Run one timed, authorised recovery drill and record measured RPO and RTO, then re-issue the DR certificate.
5. Items 19-24 remain owner/client responsibilities and are not converted into source-closure blockers.

## Change-control statement

- This PR is based on the exact current `main` SHA `cd64a030e7f94e55d675006cbc82966910131e44`.
- No direct write to `main`; no merge is performed by this change.
- No production deployment, database migration, backup setting change, secret rotation, permissions change, or domain change is performed by this documentation PR.
- This certificate preserves the distinction between successful execution, independently inspected evidence, proposed objectives, and formally certified outcomes.


## Update 2026-12-28 (late) — remaining evidence items and controls added

- B2 run `52216953266` artifact content read: `status=PASS`, `sourceCommit=6692e5cac0dd17a69dfdf7396f9aa599e24a7131`, `bytes=1406726`, `sha256=609dc4e204dce014f235999d0ce498fb317a8439ade9a0f5dde00d142077dbd1`, `remoteReadback=PASS`, `remoteDecrypt=PASS`, `pgRestoreList=PASS`, `fullRestoreDrill=PASS`, 191 tables / 10,581 rows / 128 migration-ledger rows, GOVERNANCE lock until 2027-02-01.
- Backup age control added: `.github/workflows/opscore-backup-freshness-alert.yml` (hourly `cron: '17 * * * *'`) evaluates the newest B2 `.aesgcm` object against the 24-hour RPO window with `backend/scripts/backup-freshness-gate.js` and escalates any breach or any scheduled run waiting for human approval as a tracked issue.
- Recovery drill control added: `.github/workflows/opscore-recovery-drill-rto.yml` + `backend/scripts/run-recovery-drill.js` download the newest B2 object, decrypt it, restore it into a disposable PostgreSQL 18 target, and emit `opscore.recovery-drill-certificate.v1` with measured elapsed seconds against the certified 28,800-second RTO, including restored RLS-enabled table and policy counts.
- Still pending: the first automatic `schedule` execution of the backup workflow (next occurrence 2026-12-29 02:40 UTC).
