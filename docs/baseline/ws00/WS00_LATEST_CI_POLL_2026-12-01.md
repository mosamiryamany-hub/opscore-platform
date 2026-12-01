# WS-00 latest CI poll — 2026-12-01

## PR #601 — combined candidate

- Exact head: `d78d4c010f9dcb23d4067c3a93f9d608204fd6df`; base main; 8 ahead / 0 behind; Draft; 7 files.
- OpsCore CI run `46606306111`: **QUEUED**.
- Vercel run `46606306152`: **QUEUED**.
- Android Preview run `46606306092`: **QUEUED**.
- No current-head test or acceptance result is claimed.
- PR #601 combines the previously reviewed mobile/SBOM fix and HMAC-attestation semantics correction.

## Parent evidence only — PR #598 / #600 (both closed unmerged)

On #598 parent head `de546669842a84cdccd4ba27789895b64acc6c39`:
- OpsCore verify: SUCCESS.
- Mobile audit gate: PASS, full and production trees 0 unaccepted.
- Isolated PostgreSQL 18 RLS/HTTP acceptance: SUCCESS.
- Vercel source verification: SUCCESS.
- Reusable Vercel PostgreSQL acceptance: SUCCESS.
- Additional Vercel isolated assertion: SUCCESS.
- `vercel-contract-verify`: SUCCESS.
- Android Preview: SUCCESS; artifact ID `15465209614`, SHA-256 `23d0f5c4b93bb51340f2f62015b654a73f23a55bd9a89fb6075cc9d637ce687b`.
- Self-hosted Compose, Production PITR and Neon Preview checks: SKIPPED.

On #600 parent head `901f744a92aca0641235ea46595b49fe2e7db3e2`:
- `release-proof.test.js`: 18/18 PASS.
- Full OpsCore and Vercel source verify failed at the known main-branch mobile audit finding `cross-spawn@7.0.6 / GHSA-ghv9-86vm-4v8m`.
- Other backend/release/provenance/security and route acceptance steps passed.

## Repository safety

- Current main remains `c9b3a5cc21990997cfa89a1e8625bb0a1170d076`.
- Current open PR count: 37.
- PR #594 is no longer open; PR #601 remains Draft.
- PR #598 and #600 are closed unmerged as superseded by #601.
- No merge, Production mutation, Neon probe, AWS/provider operation, or buyer acceptance was performed.
- Working ledger: 3 CLOSED / 26 PARTIAL / 146 OPEN / 67 BLOCKED (242 total). Section 1 remains in progress.

## Refresh — latest observed head at 2026-12-01 08:43Z

- PR #601 latest exact head: `6ad435c0d6d659fb7a521a7d716de2dfa5ab7831`; 14 commits ahead / 0 behind `main`; 10 changed files; Draft; no submitted reviews.
- Latest-head runs: OpsCore CI `46609470366` QUEUED; Android Preview `46609470400` QUEUED; Vercel `46609470222` PENDING; release-inventory preview `46609470286` PENDING.
- Immediately preceding preview run `46609338858` for head `b1c9bd345be3f06555d2c50d0c51bfc94c5ff330` ended CANCELLED. The PR advanced to `6ad435c...`; do not treat cancellation as PASS or failure of the build steps. The current head must finish its own run.
- `self-hosted-compose-fresh-db-acceptance` remains SKIPPED on the current OpsCore run. No external S3/Object Lock, production PITR, Neon or buyer acceptance is proven.
- Current `main` remains `c9b3a5cc21990997cfa89a1e8625bb0a1170d076` and still has `cross-spawn@7.0.6`; PR #601 candidate has `cross-spawn@7.1.0`. No merge.


## Refresh — latest observed PR #601 head at 2026-12-01 08:45Z

- PR #601 exact head: `046dab7b06f197e48409f11a640083720e0a4e26`; 17 commits ahead / 0 behind main; 10 changed files; Draft; no reviews.
- Latest-head runs: release-inventory preview `46609834727` PENDING; Android Preview `46609834623` QUEUED; OpsCore CI `46609834853` QUEUED; Vercel `46609835046` PENDING.
- Previous head `6ad435c0d6d659fb7a521a7d716de2dfa5ab7831` Vercel and release-preview runs `46609470222` / `46609470286` were cancelled after the PR advanced. No result is carried forward.
- Main remains `c9b3a5cc21990997cfa89a1e8625bb0a1170d076` and still resolves cross-spawn 7.0.6; candidate branch resolves 7.1.0. No merge.


## Refresh — 2026-12-01 08:58Z, exact PR #601 head

- Latest observed PR #601 head: `4c7469d503fc47c85c2c2ea8ed7cfc78b00a8acc`; 20 commits ahead / 0 behind current main; 10 changed files; Draft; no reviews.
- Exact-head workflow runs: Vercel `46610852955` PENDING; release-inventory preview `46610853066` QUEUED; OpsCore CI `46610852966` QUEUED; Android Preview `46610852949` QUEUED. No exact-head PASS is available.
- The release preview workflow now writes an unsigned external statement bound to the ZIP SHA-256 and byte count. It must remain explicitly NOT_ATTESTED, non-distributable and non-production-certified. No preview artifact has been produced yet.
- Direct lockfile comparison remains: main `cross-spawn@7.0.6`; #601 `cross-spawn@7.1.0`. No merge.


## Refresh — 2026-12-01 09:04Z, checksum-validator correction

- PR #601 latest head: `7fd75a8edbdaa12d315b055252b7409a33f8e109`; 23 commits ahead / 0 behind main; 11 files; Draft; no reviews.
- Previous head `4c7469d503fc47c85c2c2ea8ed7cfc78b00a8acc` release-preview run `46610853066` completed FAIL at `Verify preview archive metadata and non-release status` with `PREVIEW_CHECKSUM_LINE_INVALID_OR_DUPLICATE`. All preceding install, dependency audits, release regression, SBOM/license regeneration, API/OpenAPI inventory, mobile preflight, package build and unsigned archive statement steps passed.
- Root cause confirmed by source: workflow split used a double-escaped regex, while `scripts/package-release.js` writes actual newline-separated SHA-256 records. Corrected to `split(/\\r?\\n/)` in commit `e88290c1d9757b89c45176b3e3321514dbdc3c0b`; added a release-test-runner regression test in commit `7fd75a8edbdaa12d315b055252b7409a33f8e109`.
- New exact-head runs: Vercel `46613075173` PENDING; release preview `46613075035` QUEUED; OpsCore CI `46613075122` QUEUED; Android Preview `46613075044` QUEUED. The fix is not accepted until these exact-head checks finish and the artifact is inspected.


## Refresh — 2026-12-01 09:14Z, mobile audit provenance

- Latest PR #601 head: `6d84dadbc82b649e3e49b3738dfcbc7cdcd882fa`; 27 commits ahead / 0 behind main; 13 files; Draft; no reviews.
- The previous preview artifact (run `46613075035`, artifact `15469427869`) was independently verified: outer artifact digest matched GitHub; nested package SHA-256 and byte count matched its external statement; 1,017 manifest entries and checksums verified. It is from predecessor head `7fd75a8...` only.
- Independent inspection found the predecessor mobile audit evidence commit field contained synthetic merge SHA `f7eada6...` instead of the checked-out PR head. Corrected the audit gate to bind `CI_COMMIT_SHA`/git HEAD and fail on mismatch; the preview workflow now passes exact PR head; added `mobile-audit-provenance.test.js`.
- Current exact-head runs: release preview `46614624039` QUEUED; OpsCore CI `46614623101` QUEUED; Android `46614623107` QUEUED; Vercel `46614623263` PENDING. Do not accept the predecessor artifact as current-head evidence.
