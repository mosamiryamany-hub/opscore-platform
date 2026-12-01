# WS-00 — Latest Evidence Snapshot (2026-12-01)

## Baseline

- Repository: `mosamiryamany-hub/opscore-platform`
- Current `main`: `c9b3a5cc21990997cfa89a1e8625bb0a1170d076` (unchanged)
- Current open PR count: 41
- All 41 open PR heads have been compared against current main; the detailed base/ahead/behind/merge-base inventory and branch-family findings are in `BASELINE_REFRESH_2026-12-01.md`.
- Complete check/review inventory and unique-diff adjudication for all 41 PRs remain outstanding.

## Candidate PR #598 — mobile dependency and SBOM correction

- Head: `de546669842a84cdccd4ba27789895b64acc6c39`
- Base: current main; Draft and unmerged.
- Changes: pin `cross-spawn@7.1.0`, lockfile, installed-version regression guard, regenerated CycloneDX SBOM and third-party license inventory.
- OpsCore `verify`: **SUCCESS**.
- Mobile `npm ci --ignore-scripts`: 479 packages installed; 480 audited; 0 vulnerabilities.
- Mobile verify: **PASS**, including package override, single lock entry, original parent ranges, and installed version all confirming 7.1.0.
- Mobile custom audit gate: **PASS**, full tree 0 unaccepted and production tree 0 unaccepted.
- Vercel `vercel-source-verify`: **SUCCESS**. SBOM deterministic serial, current SBOM Git blob, source commit blob, component identity, and all license facts/totals passed. The SBOM contains 491 components and 245 dependency edges; the inventory has 491 matching records, 15 license expressions and 2 unclassified components.
- Isolated PostgreSQL 18 HTTP/RLS acceptance: **IN_PROGRESS** at last poll.
- Android Preview: **IN_PROGRESS** at last poll.
- Self-hosted Compose fresh-DB acceptance: **SKIPPED**, not passed.
- Vercel reusable PostgreSQL acceptance: **IN_PROGRESS** at last poll.

**Boundary:** The dependency and SBOM gates now pass on the candidate branch. Current main still resolves 7.0.6 because PR #598 is not merged. The full PR is not green until the remaining jobs finish and independent review is accepted.

## Candidate PR #600 — HMAC attestation vs detached signature

- Head: `901f744a92aca0641235ea46595b49fe2e7db3e2`
- Base: current main; 2 ahead / 0 behind; Draft and unmerged.
- Verified current-main defect: `readReleaseArchiveAttestation` sets `signatureVerified: true` after verifying HMAC-SHA256 metadata. That proves the HMAC attestation, not the separate detached Sigstore bundle.
- Candidate correction: `attestationVerified: true` for valid HMAC; `signatureVerified: false` and explicit `NOT_VERIFIED` reason for detached Sigstore; explicit false booleans for missing/invalid evidence.
- OpsCore verify and Vercel source-verify were queued/in progress at last poll; no pass claim.

## PR #553 — stale SBOM/license path

- Draft, no reviews, 11 ahead / 24 behind current main.
- Its inventory is based on older lockfiles/SBOM; its generator/verifier logic is already present on main in a more developed form; it adds a duplicate SBOM verification step to the Vercel workflow.
- PR #598 is the current candidate for the cross-spawn/SBOM refresh. Do not merge #553 wholesale.

## Working closure ledger

| Status | Count |
|---|---:|
| CLOSED | 3 |
| PARTIAL | 26 |
| OPEN | 146 |
| BLOCKED | 67 |
| **Total** | **242** |

Only Section 1 item #3 is CLOSED. Items #5, #6, #7 and #10 remain PARTIAL. Section 1 is not commercially closed; no later section has been started.

## Safety

No merge, main write, Production mutation, Neon probe, AWS/provider operation, or buyer acceptance was performed. Keep PRs #594, #598 and #600 Draft pending the remaining evidence and independent review.
