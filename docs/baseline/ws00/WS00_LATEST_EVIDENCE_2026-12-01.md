# WS-00 — Latest Evidence Snapshot (2026-12-01)

## Baseline

- Repository: `mosamiryamany-hub/opscore-platform`
- Current `main`: `c9b3a5cc21990997cfa89a1e8625bb0a1170d076` (unchanged)
- Current open PR count: **39**.
- All 39 current PR heads have been compared against current main. The detailed historical ancestry, check-run and branch-family evidence is retained in `BASELINE_REFRESH_2026-12-01.md`; this snapshot supersedes its earlier 40/41-PR counts.
- PRs #553, #579, #595, #596, #597 and #599 are closed unmerged; #598 and #600 are the current candidate branches for mobile dependency remediation and release-proof semantics.

## Candidate PR #598 — mobile dependency and SBOM correction

- Head: `de546669842a84cdccd4ba27789895b64acc6c39`
- Base: current main; Draft and unmerged.
- Changes: pin `cross-spawn@7.1.0`, lockfile, installed-version regression guard, regenerated CycloneDX SBOM and third-party license inventory.
- OpsCore CI run `46604949057`: **SUCCESS**.
  - `verify`: SUCCESS.
  - Isolated PostgreSQL 18 RLS/HTTP acceptance: SUCCESS.
  - Custom mobile audit gate: **PASS**, full tree 0 unaccepted and production tree 0 unaccepted.
  - Mobile `npm ci` and runtime version guards passed.
  - Self-hosted Compose fresh-DB acceptance: **SKIPPED**.
- Vercel run `46604949136`:
  - `vercel-source-verify`: **SUCCESS**, including SBOM source verification.
  - Reusable isolated PostgreSQL 18 acceptance: **SUCCESS**.
  - Additional Vercel isolated assertion and `vercel-contract-verify`: queued at last poll.
  - Production PITR and Neon Preview probes: **SKIPPED**.
- Android Preview run `46604949151`: still in progress at last poll; Gradle plugin resolution passed and APK build remained in progress.
- SBOM: 491 components, 245 dependency edges. License inventory: 491 matching records, 15 license expressions, 2 unclassified components. Legal status remains `INVENTORY_ONLY_NOT_LEGAL_CLEARANCE`.

**Boundary:** dependency and SBOM gates are green on this candidate branch. Current main still resolves `cross-spawn@7.0.6` because PR #598 is not merged. Keep Draft until Android completes and independent review accepts; no Production/Neon PITR evidence is claimed.

## Candidate PR #600 — HMAC attestation vs detached Sigstore

- Head: `901f744a92aca0641235ea46595b49fe2e7db3e2`
- Base: current main; 2 ahead / 0 behind; Draft.
- Verified current-main defect: `readReleaseArchiveAttestation` reports `signatureVerified: true` after verifying HMAC-SHA256 archive metadata. This proves the HMAC attestation, not the separate detached Sigstore bundle.
- Candidate correction reports `attestationVerified: true`, `signatureVerified: false`, and explicit `NOT_VERIFIED` status/reason for detached Sigstore. PR #579 was closed unmerged as the older superseded implementation.
- OpsCore CI run `46605449251`: `verify` **FAILED only at the mobile custom audit gate**; all earlier backend, release regression, provenance and security checks passed. The exact blocker is `cross-spawn@7.0.6 / GHSA-ghv9-86vm-4v8m` in both full and production trees.
- Vercel source-verify run `46605449391`: **FAILED at the same mobile audit gate**. SBOM verification, backend release regression, provenance, security audit and route acceptance completed successfully.
- PostgreSQL 18 acceptance jobs were still in progress at last poll. No PR review has been submitted.
- Revalidate #600 on a base containing the approved #598 dependency fix; do not bypass or allowlist the mobile advisory.

## PR #594 — WS-00 evidence package

- Head: `a6668344ef0fb65ec3e16eea5d4e17fd79f2425e`
- Base: current main; Draft and unmerged.
- Five changed documentation files: the baseline refresh, working 242-item ledger, latest evidence snapshot, latest CI poll, and CI delta note.
- No source/runtime code changed by this PR. No reviews submitted; current PR checks were queued at last poll.
- The historical append-only baseline report contains older inventory snapshots; use this file as the current snapshot.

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