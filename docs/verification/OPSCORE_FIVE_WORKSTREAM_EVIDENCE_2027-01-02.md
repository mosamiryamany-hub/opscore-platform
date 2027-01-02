# OpsCore five-workstream evidence provenance snapshot — 2027-01-02

**Classification:** interim execution record; not a release certificate and not a CLOSED declaration.

## Source baseline and safety boundary

- Repository: `mosamiryamany-hub/opscore-platform`
- Exact `main` baseline: `fd9212690646e2cf85ef9c9d91b8d10324b3a43a`
- Revalidation: GitHub compare `fd9212690646e2cf85ef9c9d91b8d10324b3a43a...main` returned `identical`, `ahead_by=0`, `behind_by=0`.
- All work below is on independent PR branches. No direct `main` edit, merge, production deployment, production DB change, or authentication-provider/environment change was performed.

## Baseline evidence — tied to the exact main SHA above

| Workflow | Run | Result | Scope boundary |
|---|---:|---|---|
| OpsCore CI | 53128074259 (#8731) | success | Source/CI result only |
| Vercel Deploy workflow | 53128074358 (#8206) | success | `vercel-source-verify` and disposable PostgreSQL 18 acceptance succeeded; Production Neon PITR probe, Preview migration and `deploy` jobs were skipped |
| Android Commercial Release | 53128074245 (#1002) | failure | Fail-closed mobile dependency audit stopped the build before native build |
| iOS Native Archive Validation | 53128074250 (#823) | failure | Fail-closed mobile dependency audit stopped the archive build |

The baseline lockfile still contains vulnerable `ws` resolutions: `7.5.14`, `7.5.15`, and `8.23.2`. Do not interpret the baseline CI pass as closing this mobile issue.

## Workstream 1 — mobile ws dependency remediation

- PR: #1352 — https://github.com/mosamiryamany-hub/opscore-platform/pull/1352
- Branch: `fix/mobile-ws-security-advisories-20270101`
- Latest commit: `e3da5a503cc6411bd51ca15db92ff487a982fa99`
- Changed files: `mobile/scripts/dependency-upgrade-gate.js`; `mobile/scripts/dependency-upgrade-gate.test.js`; PR branch also contains the lockfile remediation.
- Regression contract: exactly three `ws` lockfile copies must resolve to `7.5.16` ×2 and `8.23.4` ×1; any extra, missing or downgraded copy fails the dependency gate.
- Actual latest-head result: Vercel workflow run 53233149062 (#8322) completed the `mobile-dependency-audit` job successfully. Its completed steps include mobile audit unit tests, full-tree and production-tree npm audit, sync/auth offline safety verification, and exact-commit audit evidence upload.
- Android candidate validation: run 53233148991 (#1006), **success**. It produced an ephemeral-test-signed APK/AAB CI artifact (artifact ID 18439334177; SHA-256 `961081f18a4038e372c181480a9b1e46627851d1a83ce84d7e4b97d55d62bca8`). This is not commercial signing or physical-device proof. Commercial release job was skipped.
- iOS unsigned archive validation: run 53233148946 (#826), still in progress at latest check; Xcode 26.4.1, locked dependency install, native gates, CocoaPods and Swift scope checks passed; unsigned archive build was in progress.
- Commands exercised by the workflow: `npm ci`, mobile dependency gate/unit tests, full and production-tree `npm audit`, mobile verification and platform candidate-validation.
- Status: **PARTIAL** — dependency audit and Android candidate passed; iOS unsigned archive pending.

## Workstream 2 — authentication policy review

- PR: #1358 — https://github.com/mosamiryamany-hub/opscore-platform/pull/1358
- Branch: `fix/auth-policy-evidence-20270102`
- Latest commit: `c4ed082e0c7dd812fe1ef6174e37d374e3a70f96`
- Changed files: `backend/docs/EMAIL_OTP_LOGIN.md`; `backend/test/security.test.js`.
- Confirmed source behavior on baseline: `backend/src/security.js` implements `authProviderGate()` as unconditional `'local'`; its comments explicitly state legacy `AUTH_MODE` values cannot re-enable OIDC, social login or OTP.
- Change: remove a contradictory retired OTP-secret fallback instruction and add a regression test for `local`, `email_otp`, `oidc`, `hybrid`, unexpected and unset `AUTH_MODE` values.
- Latest-head OpsCore CI run 53233224886 (#8880): **success**. Backend `security.test.js`: 14 passed, 0 failed; full backend regression suite: 426 files passed, 2,220 tests passed, 0 failed.
- Command: `cd backend && npm run test:node` (full backend Node test suite).
- Status: **PASS for source policy and regression acceptance**. No OIDC activation or policy change; no production login smoke test is claimed.

## Workstream 3 — real Chromium PWA acceptance

- PR: #1359 — https://github.com/mosamiryamany-hub/opscore-platform/pull/1359
- Branch: `test/pwa-chromium-update-lifecycle-20270102`
- Latest commit: `2d9aaa997286e1c83b516243ea1505d3cb773636`
- Changed file: `backend/scripts/pwa-map-browser-audit.js`.
- Existing real-browser checks cover root-scope Service Worker registration, offline public-shell availability, network-only private API behavior, and absence of `/api/*` entries in Cache Storage.
- Added an actual Chromium update cycle: temporarily change the served app Service Worker cache version in the disposable CI checkout, call `registration.update()`, wait for the new worker's install/activate path and new cache, verify old cache cleanup, and restore the checked-out source in `finally`.
- First PWA run 53233272322 (#701) executed real Chromium and failed one of 34 checks (1 failure, 0 axe violations); artifact 18439208437 was uploaded. The failed assertion checked old-cache deletion before activation cleanup completed.
- Corrected test waits for the new worker to become the active `activated` worker before checking old-cache deletion.
- Latest head: `c360b58dfeb2a0495e3a547797ef72e06238b958`; retest run 53234737107 (#702) is queued.
- Command: `node backend/scripts/pwa-map-browser-audit.js` after workflow dependency installation and local static server startup.
- Status: **PENDING RETEST**; not closed.

## Workstream 4 — concurrent signed tenant sessions and RLS

- PR: #1360 — https://github.com/mosamiryamany-hub/opscore-platform/pull/1360
- Branch: `test/signed-tenant-concurrent-sessions-20270102`
- Latest commit: `031a21169a3529a78d05f304b9474a6278c1425f`
- Changed file: `backend/scripts/signed-tenant-context-postgres-gate.js`.
- Added one paired `Promise.all` batch (two real HTTP requests sent simultaneously) using distinct seeded Tenant A and Tenant B session tokens. Every response must return only the caller's tenant row and must not expose the foreign tenant row. This preserves the original request volume while testing simultaneous sessions; existing Signed Tenant Context, HMAC, raw-GUC forgery, RLS and cleanup checks remain.
- First run 53233320168 (#8882) failed later at attachment listing because Tenant B received 429 `FIREWALL_RATE_LIMITED` after the earlier 24-request expansion. The test was reduced to one concurrent pair to avoid contaminating subsequent acceptance checks.
- Latest head: `13a89054433e98da36fede78a0db3483c3f1495a`; exact-head OpsCore CI run 53234742100 (#8887), Vercel run 53234742110 (#8330), and S3-S5 acceptance run 53234742315 (#3356) are pending/running.
- Workflow command: `node scripts/signed-tenant-context-postgres-gate.js` in the isolated PostgreSQL 18 acceptance job.
- Status: **PENDING RETEST**. Even a passing disposable-DB run is not Production certification.

## Workstream 5 — evidence/source provenance

- This document binds baseline claims to `fd9212690646e2cf85ef9c9d91b8d10324b3a43a` and records separate exact PR head SHAs and run IDs for each workstream.
- Do not reuse a PASS from a different SHA as proof for a newer branch head.
- Do not equate a successful Vercel workflow with deployment: baseline run 53128074358 had its `deploy` job skipped.
- Do not equate disposable PostgreSQL evidence with Neon Production, Production PITR, or production tenant-isolation certification.
- Status: **PARTIAL** — baseline provenance checked; new exact-head workflow results remain pending and must be rebound after completion.

## Final status

No workstream is marked CLOSED in this snapshot. Pending evidence: Android and iOS latest-head candidate outcomes; authentication exact-head regression suite; Chromium PWA registration/update/offline/cache report; concurrent Tenant A/B PostgreSQL HTTP/RLS gate; and final evidence rebinding to the resulting exact SHAs and workflow runs.


## Follow-up execution and root-cause corrections — 2027-01-02 02:18 UTC

This section supersedes the earlier interim status where subsequent exact-head runs have completed or code was corrected.

### Authentication exact-head result

- PR #1358 head `c4ed082e0c7dd812fe1ef6174e37d374e3a70f96`.
- OpsCore CI run 53233224886 (#8880): **success**.
- Backend `security.test.js`: 14 passed, 0 failed.
- Full backend regression summary in the same job: 426 files passed, 0 failed; 2,220 tests passed, 0 failed.
- The regression test for legacy `AUTH_MODE` values is included in `security.test.js`.
- Status: **PASS for current local-only policy source/test acceptance**. This is not OIDC enablement or a production login smoke test.

### Mobile latest-head result

- PR #1352 head `e3da5a503cc6411bd51ca15db92ff487a982fa99`.
- Dependency audit run 53233149062 (#8322): success.
- Android candidate validation run 53233148991 (#1006): **success**; commercial-release job skipped.
- Android CI artifact: ID 18439334177, 167,610,959 bytes; digest `sha256:961081f18a4038e372c181480a9b1e46627851d1a83ce84d7e4b97d55d62bca8`. This is a CI artifact, not physical-device installation evidence or commercially signed release proof.
- iOS unsigned archive run 53233148946 (#826) remained in progress at this snapshot, building the unsigned device archive.
- Status: **PARTIAL** — Android candidate passed; iOS result pending; no physical device test.

### PWA first-run failure and correction

- Initial PWA run 53233272322 (#701) failed one of 34 checks: old cache still existed at the instant the new cache was observed. The logs showed both old and new cache keys; this was a test synchronization defect because cache creation happens during install before activate cleanup completes.
- Corrected the browser audit to listen for `updatefound`, wait for the new worker to reach `activated` and become `registration.active`, then assert the old cache is deleted. This tests the actual lifecycle instead of assuming install-cache creation means activation completed.
- Latest PR #1359 head: `c360b58dfeb2a0495e3a547797ef72e06238b958`.
- New PWA run 53234737107 (#702) was queued at this snapshot.
- Status: **PENDING RETEST**.

### Tenant isolation first-run failure and correction

- Initial concurrent test run 53233320168 (#8882) failed later in the same acceptance gate at the attachment-list check: Tenant A returned 200, Tenant B returned 429 `FIREWALL_RATE_LIMITED`.
- The first version had added 24 extra authenticated HTTP requests before later checks, exceeding the disposable test server's firewall request budget. This was a test-load interaction, not evidence of cross-tenant data disclosure.
- Corrected the test to send exactly one paired concurrent batch (two real authenticated HTTP requests, one per distinct signed tenant session). This preserves the prior sequential test's request count while making the requests concurrent and checking both tenant-specific customer rows.
- Latest PR #1360 head: `13a89054433e98da36fede78a0db3483c3f1495a`.
- New exact-head workflows were queued: OpsCore CI run 53234742100 (#8887), Vercel source/deploy-bound run 53234742110 (#8330), and S3-S5 PostgreSQL acceptance run 53234742315 (#3356).
- Status: **PENDING RETEST**. No tenant isolation pass is claimed from the failed first run.

### Current closeout status

- Authentication: **PASS** for exact-head backend regression suite.
- Mobile: **PARTIAL** (dependency audit and Android candidate pass; iOS unsigned archive pending).
- PWA: **PENDING RETEST** after synchronization correction.
- Tenant isolation: **PENDING RETEST** after request-volume correction.
- Evidence: this follow-up records both failed runs and root-cause corrections; final evidence rebinding still requires completed latest-head workflows.


## Follow-up execution results — 2027-01-02 02:30 UTC

This section supersedes pending statements in the earlier interim sections and the 02:18 UTC follow-up above.

### Mobile — iOS unsigned archive completed

- PR #1352 exact head: `e3da5a503cc6411bd51ca15db92ff487a982fa99`.
- iOS workflow run 53233148946 (#826), job 164850685825: **success**; Xcode emitted `** ARCHIVE SUCCEEDED **`.
- Artifact ID 18440511295, 30,671,544 bytes; uploaded SHA-256 digest `045a8b03c9b737922f2632c2cc8be1103dcd5a0680f1c4b540af8b9c5bf1b4cd`.
- The archive metadata explicitly states `UNSIGNED_BUILD_VALIDATION_ONLY` and `NOT_SIGNED_NO_OWNER_CERTIFICATE`. This is not App Store/TestFlight distribution, owner-signed release, or physical-device proof.
- Combined with mobile audit run 53233149062 and Android candidate run 53233148991, CI mobile build validation is **PASS** within those boundaries. Physical Android/iOS installation and commercial signing remain unverified.

### PWA — exact-head Chromium retest passed

- PR #1359 exact head: `c360b58dfeb2a0495e3a547797ef72e06238b958`.
- PWA Browser Acceptance run 53234737107 (#702), job 164855904559: **success**.
- Real Chromium report emitted `"failed": 0`; artifact ID 18440142343 (1,295,200 bytes), digest `366f9826dd94506f8cba5af0ec63df3a95520e17171ed964a8ec7adec87b95a9`.
- This closes the PWA browser acceptance test on this exact head. It does not certify a deployed production domain or every browser/device.

### Signed tenant / PostgreSQL / PostGIS — exact-head isolated acceptance passed

- PR #1360 exact head: `13a89054433e98da36fede78a0db3483c3f1495a`.
- OpsCore CI run 53234742100 (#8887), job 164855920351: **success**.
- Vercel source/deploy-bound run 53234742110 (#8330), job 164855921710: **success**; source verification, Cosign PR signature acceptance and deploy-bound isolated PostgreSQL acceptance passed. The `deploy` job was skipped.
- S3-S5 acceptance run 53234742315 (#3356), job 164855921112: **success** for real PostgreSQL 18 + PostGIS + pgvector migration/RLS/restore acceptance.
- Both primary isolated HTTP acceptance logs report `CALLER_BOUND_TENANT_MATRIX=PASS routes=453` and `CALLER_BOUND_LOGICAL_RESTORE=PASS tables=191`. The route matrix includes cross-tenant work-order/customer read, update, delete and restore denial, evidence chunk write denial, notification isolation, and preservation of Tenant A records after Tenant B probes.
- Important explicit boundary in the same logs: `PRODUCTION_TENANT_AND_NEON_PITR_CERTIFICATION=false`. Production Neon PITR and formal production tenant-isolation certification were not performed; preview and PITR jobs were skipped. This is an isolated PostgreSQL/HTTP acceptance PASS, not production certification.
- S3-S5 local Compose acceptance also passed: clean install/health, backup/restore, preserved attachment, authenticated customer/work-order readback, and recovery after disposable DNS/network/DB/ENOSPC fault injections. Its artifact evidence is CI-only and the disposable resources were cleaned up.

### Authentication and evidence provenance

- Authentication remains PASS on PR #1358 head `c4ed082e0c7dd812fe1ef6174e37d374e3a70f96`, run 53233224886 (#8880): 14/14 security tests and 2,220/2,220 backend tests.
- This evidence document is updated on its own documentation branch. It does not alter `main`, Production, credentials, or runtime behavior.

### Closeout classification

- Authentication source-policy regression: **PASS**.
- Mobile dependency audit + Android candidate + iOS unsigned archive: **PASS within CI build-validation scope**; signing and physical-device acceptance remain **UNVERIFIED**.
- PWA real-Chromium browser acceptance: **PASS**.
- Signed tenant concurrent sessions + 453-route matrix + isolated PostgreSQL/PostGIS acceptance: **PASS in disposable CI environments**; Production tenant/PITR certification remains **OPEN / NOT CERTIFIED**.
- Self-hosted Compose restore/fault-recovery acceptance: **PASS in disposable CI environment**; production RPO/RTO and live customer environment remain **UNVERIFIED**.

No merge, production deployment, production database mutation, OIDC activation, owner signing, or physical-device test was performed. Do not mark the entire product or release CLOSED from these CI results alone.
