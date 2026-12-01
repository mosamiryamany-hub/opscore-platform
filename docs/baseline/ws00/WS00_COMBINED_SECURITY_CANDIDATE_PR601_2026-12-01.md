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


## Refresh — 2026-12-01 08:43Z (supersedes the older head snapshot above)

- Latest PR #601 head: `6ad435c0d6d659fb7a521a7d716de2dfa5ab7831` (14 ahead / 0 behind main), 10 changed files, Draft, no reviews submitted.
- Current-head runs: OpsCore CI `46609470366` QUEUED; Android Preview `46609470400` QUEUED; Vercel `46609470222` PENDING; release-inventory preview `46609470286` PENDING.
- Prior head `b1c9bd345be3f06555d2c50d0c51bfc94c5ff330` release-preview run `46609338858` was cancelled after PR advancement; this is not a completed validation result.
- Direct file comparison confirms main mobile lock resolves `cross-spawn@7.0.6` while #601 resolves `7.1.0` with exact npm registry tarball URL and SHA-512 integrity; `mobile/package.json` adds exact override. Thus the advisory is not fixed on main.
- Current candidate is still unaccepted: no exact-head CI PASS, no Android artifact, no release-inventory artifact, and no independent review yet.


## Refresh — 2026-12-01 08:45Z

Latest exact PR #601 head is `046dab7b06f197e48409f11a640083720e0a4e26` (17 ahead / 0 behind main, 10 changed files), still Draft, no submitted reviews. Exact-head runs: release inventory preview `46609834727` PENDING; Android Preview `46609834623` QUEUED; OpsCore CI `46609834853` QUEUED; Vercel `46609835046` PENDING. The immediately preceding head's Vercel and release-preview runs were cancelled after the PR advanced; they are not PASS. Candidate not yet accepted.


## Refresh — 2026-12-01 08:58Z

Current exact PR #601 head is `4c7469d503fc47c85c2c2ea8ed7cfc78b00a8acc` (20 ahead / 0 behind main; 10 changed files), Draft, no reviews. Current-head runs: Vercel `46610852955` PENDING; release inventory `46610853066` QUEUED; OpsCore CI `46610852966` QUEUED; Android Preview `46610852949` QUEUED. The latest workflow adds an unsigned external archive digest statement bound to ZIP SHA-256 and byte count; no artifact or exact-head PASS exists. Main remains on cross-spawn 7.0.6.
