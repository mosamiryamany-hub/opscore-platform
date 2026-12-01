# WS-00 combined security candidate — PR #601 (2026-12-01)

- PR #601 is Draft/open/unmerged.
- Branch: `fix/security-mobile-and-release-attestation-20261201`.
- Base main: `c9b3a5cc21990997cfa89a1e8625bb0a1170d076`.
- Head: `d78d4c010f9dcb23d4067c3a93f9d608204fd6df` (8 ahead / 0 behind).
- Seven changed files: mobile package/lock/runtime guard, CycloneDX SBOM, third-party license inventory, release-proof implementation and tests.

## Mobile dependency / SBOM

- Pins `cross-spawn@7.1.0` using npm override and published registry SHA-512 integrity.
- Preserves original parent ranges for `@expo/spawn-async@1.8.0` and `@react-native/debugger-shell@0.88.1`.
- Runtime guard checks the override, sole lock entry, parent ranges and installed package version.
- Regenerated CycloneDX 1.6 SBOM and third-party license inventory from exact backend/mobile lockfiles.
- Parent PR #598 candidate proved mobile npm install with 0 vulnerabilities, full/production audit gates PASS, SBOM/license verification PASS, OpsCore verify PASS and isolated PostgreSQL 18 HTTP/RLS PASS. Android Preview and final Vercel contract assertion were still pending at last poll.

## Release-proof semantics

- Current main sets `signatureVerified: true` after HMAC-SHA256 metadata attestation. That does not prove the separate detached Sigstore bundle.
- PR #601 returns `attestationVerified: true` for valid HMAC and `signatureVerified: false` with explicit `NOT_VERIFIED` reason for detached Sigstore.
- Parent PR #600's release-proof tests passed 18/18, but its standalone branch failed the mobile audit because it was based on unpatched main. The fix is combined here.

## Superseded PRs

- PR #598 closed unmerged, superseded by #601.
- PR #600 closed unmerged, superseded by #601.
- No merge to main.

## Acceptance boundary

PR #601 was opened to trigger full CI on the combined current-main candidate. Initial OpsCore, Vercel, PostgreSQL and Android checks were queued. No latest-head PASS claim is made until those checks complete.

Main remains `c9b3a5cc21990997cfa89a1e8625bb0a1170d076`. No Production mutation, Neon probe, AWS operation, or buyer acceptance was performed. Working ledger remains 3 CLOSED / 26 PARTIAL / 146 OPEN / 67 BLOCKED. Section 1 remains in progress.
