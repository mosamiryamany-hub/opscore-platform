# WS-00 — Latest Evidence Snapshot (2026-12-01)

## Baseline

- Repository: `mosamiryamany-hub/opscore-platform`
- Current `main`: `c9b3a5cc21990997cfa89a1e8625bb0a1170d076` (unchanged)
- Current open PR count: **37**.
- All current PR heads have been enumerated. The historical ancestry and branch-family analysis is retained in `BASELINE_REFRESH_2026-12-01.md`; branch/tag/release facts are in `WS00_BRANCH_TAG_RELEASE_INVENTORY_2026-12-01.md`. This snapshot supersedes earlier 40/41/39-PR counts.
- Superseded candidate PRs #553, #579, #595, #596, #597, #598, #599 and #600 are closed unmerged. **PR #601 is the combined current-main candidate** for mobile dependency remediation, SBOM/license inventory and release-proof semantics.

## Canonical candidate PR #601 — combined mobile, SBOM and release-proof correction

- Head: `d78d4c010f9dcb23d4067c3a93f9d608204fd6df`
- Base: current main `c9b3a5cc21990997cfa89a1e8625bb0a1170d076`; 8 ahead / 0 behind.
- Draft; 7 changed files; no reviews submitted.
- Combines the previously reviewed #598 mobile/SBOM correction and #600 HMAC-vs-detached-Sigstore correction.
- Mobile changes: exact `cross-spawn@7.1.0` override and lockfile integrity, one-entry lock guard, preserved parent semver ranges, installed-version regression check.
- SBOM/license changes: CycloneDX 1.6, 491 components / 245 dependency edges; 491 license inventory records, 15 license expressions, 2 unclassified components. Legal status remains `INVENTORY_ONLY_NOT_LEGAL_CLEARANCE`.
- Release-proof changes: valid HMAC attestation returns `attestationVerified: true`; detached Sigstore remains `signatureVerified: false` with explicit `NOT_VERIFIED` reason until implemented.
- Exact-head OpsCore CI run `46606306111`, Vercel run `46606306152`, and Android run `46606306092` were all **QUEUED** at the last poll. No latest-head PASS is claimed.

### Parent-branch evidence (not a substitute for #601 latest-head CI)

On the mobile/SBOM-only parent head `de546669842a84cdccd4ba27789895b64acc6c39` (closed PR #598):
- OpsCore `verify`: SUCCESS.
- Mobile `npm ci` and custom full/production audit: PASS, 0 unaccepted findings in both scopes.
- Isolated PostgreSQL 18 RLS/HTTP acceptance: SUCCESS.
- Vercel `vercel-source-verify`: SUCCESS.
- Reusable Vercel PostgreSQL acceptance: SUCCESS.
- Android Preview: SUCCESS; artifact `opscore-mobile-android-preview`, ID `15465209614`, size 60,936,855 bytes, SHA-256 `23d0f5c4b93bb51340f2f62015b654a73f23a55bd9a89fb6075cc9d637ce687b`.
- Additional Vercel isolated assertion and `vercel-contract-verify`: SUCCESS. Self-hosted Compose, Neon Preview and Production PITR were skipped.

On the release-proof-only parent head `901f744a92aca0641235ea46595b49fe2e7db3e2` (closed PR #600):
- `release-proof.test.js`: 18/18 passed.
- Full OpsCore and Vercel source verification failed only at the inherited `cross-spawn@7.0.6 / GHSA-ghv9-86vm-4v8m` mobile audit gate.
- Other backend/release/provenance/security and route-acceptance steps passed.

**Boundary:** parent PR evidence does not certify the combined PR #601. Current main still resolves `cross-spawn@7.0.6`; no fix is present on main until a reviewed, accepted integration.

## PR #594 — WS-00 evidence package

- Superseded; not currently open. Historical snapshot only; use PR #604 for the refreshed WS-00 evidence branch.
- Five changed documentation files: baseline refresh, working 242-item ledger, latest evidence snapshot, latest CI poll and CI delta note.
- No source/runtime code changed. No independent reviews submitted.
- The historical append-only baseline report contains earlier inventory snapshots; use this file as the current concise snapshot.

## Working closure ledger

| Status | Count |
|---|---:|
| CLOSED | 3 |
| PARTIAL | 26 |
| OPEN | 146 |
| BLOCKED | 67 |
| **Total** | **242** |

Only Section 1 item #3 is CLOSED in the working snapshot. Items #5, #6, #7 and #10 remain PARTIAL. Section 1 is still in progress; no later section has started.

## Safety

No merge, main write, Production mutation, Neon probe, AWS/provider operation, or buyer acceptance was performed. Main remains `c9b3a5cc21990997cfa89a1e8625bb0a1170d076`.

## Latest exact-head refresh — PR #601 (2026-12-01 08:43Z)

- Latest head `6ad435c0d6d659fb7a521a7d716de2dfa5ab7831`; 14 ahead / 0 behind current main; 10 changed files; Draft; no reviews.
- Exact-head runs: OpsCore CI `46609470366` QUEUED; Android Preview `46609470400` QUEUED; Vercel `46609470222` PENDING; release-inventory preview `46609470286` PENDING.
- Previous head `b1c9bd3...` release-inventory run `46609338858` cancelled after PR advancement; no result from that run is treated as PASS.
- Direct package/lockfile inspection: current main resolves `cross-spawn@7.0.6`; PR #601 resolves `7.1.0` and adds an exact override. Fix remains PR-only.
- No independent review, no exact-head PASS, no release artifact, and no Android artifact yet. Self-hosted Compose remains skipped. Section 1 remains IN PROGRESS.


## Latest exact-head refresh — PR #601 (2026-12-01 08:45Z)

- Head `046dab7b06f197e48409f11a640083720e0a4e26`; 17 ahead / 0 behind current main; 10 changed files; Draft; no reviews.
- Exact-head runs: release inventory preview `46609834727` PENDING; Android Preview `46609834623` QUEUED; OpsCore CI `46609834853` QUEUED; Vercel `46609835046` PENDING.
- Previous head `6ad435c...` Vercel/release-preview runs were cancelled after advancement; no PASS carried forward. Current main remains on cross-spawn 7.0.6; fix is PR-only.


## Latest exact-head evidence — PR #601 (2026-12-01 08:58Z)

- Head `4c7469d503fc47c85c2c2ea8ed7cfc78b00a8acc` (20 ahead / 0 behind main), 10 files, Draft, no reviews.
- Current exact-head runs: Vercel `46610852955` PENDING; release inventory `46610853066` QUEUED; OpsCore CI `46610852966` QUEUED; Android Preview `46610852949` QUEUED.
- The latest preview workflow creates an unsigned archive-digest statement bound to the ZIP SHA-256 and bytes. No artifact exists yet and no commercial/production authorization is claimed.
- Main still resolves cross-spawn 7.0.6; #601 resolves 7.1.0. Fix remains PR-only.
