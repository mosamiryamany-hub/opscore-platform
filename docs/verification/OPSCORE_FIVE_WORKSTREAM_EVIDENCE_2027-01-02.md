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
- Android candidate validation: run 53233148991 (#1006), still in progress at this snapshot; dependency audit passed and native build step was in progress. Commercial release job was skipped.
- iOS unsigned archive validation: run 53233148946 (#826), still in progress at this snapshot; dependency installation was in progress, so no latest-head archive result is claimed.
- Commands exercised by the workflow: `npm ci`, mobile dependency gate/unit tests, full and production-tree `npm audit`, mobile verification and platform candidate-validation.
- Status: **PARTIAL** — dependency audit gate passed; final Android/iOS latest-head outcomes remain pending.

## Workstream 2 — authentication policy review

- PR: #1358 — https://github.com/mosamiryamany-hub/opscore-platform/pull/1358
- Branch: `fix/auth-policy-evidence-20270102`
- Latest commit: `c4ed082e0c7dd812fe1ef6174e37d374e3a70f96`
- Changed files: `backend/docs/EMAIL_OTP_LOGIN.md`; `backend/test/security.test.js`.
- Confirmed source behavior on baseline: `backend/src/security.js` implements `authProviderGate()` as unconditional `'local'`; its comments explicitly state legacy `AUTH_MODE` values cannot re-enable OIDC, social login or OTP.
- Change: remove a contradictory retired OTP-secret fallback instruction and add a regression test for `local`, `email_otp`, `oidc`, `hybrid`, unexpected and unset `AUTH_MODE` values.
- Latest-head OpsCore CI run 53233224886 (#8880) was in progress; the backend release regression suite had not completed at this snapshot.
- Command: `cd backend && npm run test:node` (full backend Node test suite); exact-head CI result remains authoritative.
- Status: **PARTIAL** — source behavior confirmed and regression test committed; exact-head test result pending. No OIDC activation or policy change.

## Workstream 3 — real Chromium PWA acceptance

- PR: #1359 — https://github.com/mosamiryamany-hub/opscore-platform/pull/1359
- Branch: `test/pwa-chromium-update-lifecycle-20270102`
- Latest commit: `2d9aaa997286e1c83b516243ea1505d3cb773636`
- Changed file: `backend/scripts/pwa-map-browser-audit.js`.
- Existing real-browser checks cover root-scope Service Worker registration, offline public-shell availability, network-only private API behavior, and absence of `/api/*` entries in Cache Storage.
- Added an actual Chromium update cycle: temporarily change the served app Service Worker cache version in the disposable CI checkout, call `registration.update()`, wait for the new worker's install/activate path and new cache, verify old cache cleanup, and restore the checked-out source in `finally`.
- Workflow: OpsCore PWA and Dispatcher Map Browser Acceptance run 53233272322 (#701), queued at this snapshot.
- Command: `node backend/scripts/pwa-map-browser-audit.js` after workflow dependency installation and local static server startup.
- Status: **PARTIAL** — test change committed; no Chromium result yet.

## Workstream 4 — concurrent signed tenant sessions and RLS

- PR: #1360 — https://github.com/mosamiryamany-hub/opscore-platform/pull/1360
- Branch: `test/signed-tenant-concurrent-sessions-20270102`
- Latest commit: `031a21169a3529a78d05f304b9474a6278c1425f`
- Changed file: `backend/scripts/signed-tenant-context-postgres-gate.js`.
- Added 12 concurrent paired batches (24 real HTTP requests) using distinct seeded Tenant A and Tenant B session tokens. Every response must return only the caller's tenant row and must not expose the foreign tenant row. Existing Signed Tenant Context, HMAC, raw-GUC forgery, RLS and cleanup checks remain.
- Exact-head OpsCore CI run 53233320168 (#8882) had started its `digital-twin-postgres-18-postgis-acceptance / isolated-postgres-rls-and-http-acceptance` job; it was still initializing the disposable PostgreSQL service at this snapshot.
- Workflow command: `node scripts/signed-tenant-context-postgres-gate.js` in the isolated PostgreSQL 18 acceptance job.
- Status: **PARTIAL** — concurrent test committed; no exact-head database result yet. Even a passing disposable-DB run is not Production certification.

## Workstream 5 — evidence/source provenance

- This document binds baseline claims to `fd9212690646e2cf85ef9c9d91b8d10324b3a43a` and records separate exact PR head SHAs and run IDs for each workstream.
- Do not reuse a PASS from a different SHA as proof for a newer branch head.
- Do not equate a successful Vercel workflow with deployment: baseline run 53128074358 had its `deploy` job skipped.
- Do not equate disposable PostgreSQL evidence with Neon Production, Production PITR, or production tenant-isolation certification.
- Status: **PARTIAL** — baseline provenance checked; new exact-head workflow results remain pending and must be rebound after completion.

## Final status

No workstream is marked CLOSED in this snapshot. Pending evidence: Android and iOS latest-head candidate outcomes; authentication exact-head regression suite; Chromium PWA registration/update/offline/cache report; concurrent Tenant A/B PostgreSQL HTTP/RLS gate; and final evidence rebinding to the resulting exact SHAs and workflow runs.
