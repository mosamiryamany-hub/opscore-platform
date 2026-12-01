# WS-00 latest CI poll — 2026-12-01

## PR #598 — exact head `de546669842a84cdccd4ba27789895b64acc6c39`

- OpsCore CI run `46604949057`:
  - `verify`: **SUCCESS**.
  - Isolated PostgreSQL 18 RLS/HTTP acceptance: **SUCCESS**.
  - Custom mobile audit: **PASS**, full tree 0 unaccepted, production tree 0 unaccepted.
  - Mobile `npm ci`, source/contracts, package override, single lock entry, parent ranges and installed `cross-spawn@7.1.0` checks all passed.
  - Self-hosted Compose fresh-DB acceptance: **SKIPPED**.
- Vercel run `46604949136`:
  - `vercel-source-verify`: **SUCCESS**.
  - Reusable isolated PostgreSQL 18 acceptance: **SUCCESS**.
  - Additional isolated assertion job `142498056286`: queued at last poll.
  - `vercel-contract-verify` job `142498056370`: queued at last poll.
  - Production Neon PITR and isolated Neon Preview probes: **SKIPPED**.
- Android Preview run `46604949151`:
  - Mobile dependency install, native project generation, Foojay plugin resolution and Gradle Plugin Portal preference all passed.
  - APK build step `Build installable preview APK`: still IN_PROGRESS.
  - Artifact upload has not started; no current-head APK artifact is yet confirmed.

**Boundary:** the mobile dependency and SBOM source-verification gates are green on the candidate branch. Main still resolves `cross-spawn@7.0.6`; PR #598 remains Draft/unmerged and has no independent review.

## PR #600 — HMAC attestation vs detached Sigstore

- Head `901f744a92aca0641235ea46595b49fe2e7db3e2`; base main; 2 ahead / 0 behind; Draft.
- Current-main defect is confirmed: HMAC-SHA256 archive-attestation verification is returned as `signatureVerified: true`, although detached Sigstore verification is not implemented.
- Candidate fix explicitly separates `attestationVerified: true` from `signatureVerified: false` and emits a detached-Sigstore `NOT_VERIFIED` reason.
- OpsCore CI verify failed only at the mobile audit gate for `cross-spawn@7.0.6 / GHSA-ghv9-86vm-4v8m`; backend/release/provenance tests passed.
- Vercel source verify failed at the same mobile gate; SBOM, backend release regression, provenance, security audit and route acceptance steps passed.
- PostgreSQL acceptance jobs remain in progress; no independent review.
- Re-run after the #598 dependency remediation is approved and integrated or after #600 is rebased onto that candidate.

## Repository safety

- Current main remains `c9b3a5cc21990997cfa89a1e8625bb0a1170d076`.
- Current open PR count: 39.
- PR #594, #598 and #600 remain Draft.
- No merge, Production mutation, Neon probe, AWS/provider operation, or buyer acceptance was performed.
- Working ledger: 3 CLOSED / 26 PARTIAL / 146 OPEN / 67 BLOCKED (242 total). Section 1 remains in progress.