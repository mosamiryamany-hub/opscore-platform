# WS-00 latest CI poll — 2026-12-01

## PR #598 — exact head `de546669842a84cdccd4ba27789895b64acc6c39`

- OpsCore CI run `46604949057`: **SUCCESS**.
  - `verify`: SUCCESS.
  - Isolated PostgreSQL 18 RLS/HTTP acceptance: SUCCESS.
  - Self-hosted Compose fresh-DB acceptance: **SKIPPED**.
- Vercel run `46604949136`:
  - `vercel-source-verify`: **SUCCESS**.
  - Reusable isolated PostgreSQL 18 acceptance: **SUCCESS**.
  - `isolated-postgres-rls-and-http-acceptance` assertion: queued at the last poll.
  - `vercel-contract-verify`: queued at the last poll.
  - Production PITR and Preview deployment-bound probes: **SKIPPED**.
- Android Preview run `46604949151`: in progress. Mobile install, native project generation and Gradle plugin resolution completed; APK build still in progress; artifact upload pending.
- Mobile install evidence: 479 packages added, 480 audited, 0 vulnerabilities.
- Runtime regression guard: confirms package override, sole lock entry, original parent ranges, and installed `cross-spawn@7.1.0`.
- Mobile custom audit gate: **PASS**, full tree 0 unaccepted and production tree 0 unaccepted.
- SBOM verify: **PASS**; deterministic serial, 491 components, 245 dependency edges, and exact lockfile-derived dependency data.
- License inventory verify: **PASS**; 491 matching component records, 15 license expressions, 2 unclassified components, source SBOM blob binding valid. Status remains `INVENTORY_ONLY_NOT_LEGAL_CLEARANCE`.

**Boundary:** All mobile dependency and SBOM source-verification gates pass on the candidate branch. PR #598 remains Draft/unmerged. Current main still resolves `cross-spawn@7.0.6`; do not claim the main branch is remediated.

## PR #600 — HMAC attestation vs detached Sigstore

- Head: `901f744a92aca0641235ea46595b49fe2e7db3e2`; base current main; 2 ahead / 0 behind; Draft.
- Current-main defect is verified: HMAC-SHA256 archive-attestation verification is returned as `signatureVerified: true`, although detached Sigstore verification is not performed.
- Candidate correction distinguishes `attestationVerified: true` from `signatureVerified: false` and emits explicit `NOT_VERIFIED` status/reason.
- OpsCore verify and Vercel source verification had not completed at the last poll.

## Current repository safety state

- `main`: `c9b3a5cc21990997cfa89a1e8625bb0a1170d076`, unchanged.
- PR #594, #598 and #600 remain Draft.
- No merge, Production mutation, Neon probe, AWS/provider operation, or buyer acceptance was performed.
- Working ledger: 3 CLOSED / 26 PARTIAL / 146 OPEN / 67 BLOCKED (242 total). Section 1 remains in progress.
