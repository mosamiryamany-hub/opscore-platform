# WS-00 combined security candidate — PR #601 (2026-12-01)

- PR #601 is Draft/open/unmerged.
- Branch: `fix/security-mobile-and-release-attestation-20261201`.
- Base main: `c9b3a5cc21990997cfa89a1e8625bb0a1170d076`.
- Latest head: `e9af2f452f10a6052a19835401b62327661ad531` (11 ahead / 0 behind).
- Eight changed files: mobile package/lock/runtime guard, CycloneDX SBOM, third-party license inventory, release-proof implementation/tests and read-only release-inventory preview workflow.

## Mobile dependency / SBOM

- Pins `cross-spawn@7.1.0` using npm override and published registry SHA-512 integrity.
- Preserves original parent ranges for `@expo/spawn-async@1.8.0` and `@react-native/debugger-shell@0.88.1`.
- Runtime guard checks override, sole lock entry, parent ranges and installed package version.
- Regenerates CycloneDX 1.6 SBOM and third-party license inventory from exact backend/mobile lockfiles.
- Parent PR #598 proved mobile npm install, full/production audit gates PASS with zero unaccepted findings, SBOM/license verification, OpsCore verify and isolated PostgreSQL 18 HTTP/RLS acceptance. Android Preview and Vercel contract checks also completed on that parent.

## Release-proof semantics

- Current main reports `signatureVerified: true` after HMAC-SHA256 metadata attestation. That does not prove the separate detached Sigstore bundle.
- PR #601 reports `attestationVerified: true` for valid HMAC and `signatureVerified: false` with explicit `NOT_VERIFIED` reason for detached Sigstore.
- Parent PR #600's release-proof tests passed 18/18; its standalone full CI was blocked by the old main mobile audit finding. The fix is combined here.

## Read-only release inventory preview

- `pull_request` trigger only (not `pull_request_target`), `contents: read`, exact-head checkout, `persist-credentials: false`.
- Backend and mobile `npm ci --ignore-scripts`; backend runtime audit, mobile full/production audit, CycloneDX/license regeneration, release regression and source-derived API/OpenAPI inventory.
- Builds an unsigned preview and asserts `commercialClosure=NOT_ATTESTED`, `distributionAuthorized=false`, `productionCertification=false`, and exact source commit.
- No secrets/signing keys, release creation, branch write or distribution. Artifact retention 7 days.

## Latest-head acceptance

- OpsCore CI `46608819592`: QUEUED.
- Android Preview `46608819605`: QUEUED.
- Vercel `46608819657`: PENDING.
- Release inventory preview `46608819589`: PENDING.
- No latest-head PASS claimed; parent results do not certify latest head.

Main remains `c9b3a5cc21990997cfa89a1e8625bb0a1170d076`. No Production mutation, Neon probe, AWS operation, or buyer acceptance was performed. Working ledger remains 3 CLOSED / 26 PARTIAL / 146 OPEN / 67 BLOCKED. Section 1 remains in progress.