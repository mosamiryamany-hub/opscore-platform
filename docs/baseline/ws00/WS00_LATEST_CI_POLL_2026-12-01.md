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
- Current open PR count: 38.
- PR #594 and combined PR #601 remain Draft.
- PR #598 and #600 are closed unmerged as superseded by #601.
- No merge, Production mutation, Neon probe, AWS/provider operation, or buyer acceptance was performed.
- Working ledger: 3 CLOSED / 26 PARTIAL / 146 OPEN / 67 BLOCKED (242 total). Section 1 remains in progress.