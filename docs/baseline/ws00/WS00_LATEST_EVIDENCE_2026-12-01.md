# WS-00 — Latest Evidence Snapshot (2026-12-01)

## Current baseline

- Repository: `mosamiryamany-hub/opscore-platform`
- Current `main`: `c9b3a5cc21990997cfa89a1e8625bb0a1170d076` (unchanged).
- Current open PR count after closing duplicate docs PR #604: **37**.
- Branch inventory: **575 unique branch refs**, CSV includes branch name, head SHA, protected flag and open-PR association; last-commit timestamps are not included.
- Tags/releases: **16 tags and 10 GitHub releases**. Latest commercial tag .20 is 111 commits behind main and shares its commit with .19. The .20 tag includes `NO_LICENSE_GRANT_NOTICE.txt`; legal inventory is not clearance.
- PR #594, #602 and #604 are closed unmerged; PR #603 is the single current WS-00 documentation PR.

## Current security candidate PR #601

- Head: `e9af2f452f10a6052a19835401b62327661ad531`
- Base: current main; 11 ahead / 0 behind; Draft; 8 changed files.
- Combines mobile dependency fix (`cross-spawn@7.1.0`), runtime guards, regenerated CycloneDX/license inventory, release-proof HMAC-vs-Sigstore correction, and read-only release-inventory preview workflow.
- The preview workflow is `pull_request` only, `contents: read`, exact-head checkout, `persist-credentials: false`, no secrets/signing keys, backend runtime audit, mobile full/production audit, SBOM/license regeneration, and an unsigned 7-day preview asserting `NOT_ATTESTED`, `distributionAuthorized=false`, `productionCertification=false`.

### Exact-head CI state

- OpsCore CI `46608819592`: QUEUED.
- Android Preview `46608819605`: QUEUED.
- Vercel `46608819657`: PENDING.
- Release inventory preview `46608819589`: PENDING.
- No current-head PASS is claimed.

### Parent-head evidence only

On parent head `d78d4c010f9dcb23d4067c3a93f9d608204fd6df`:
- OpsCore CI overall, verify, CodeQL, mobile audit, release-proof tests and isolated PostgreSQL 18/PostGIS/HTTP/Dispatcher Map acceptance: SUCCESS.
- Vercel source verification and deploy-bound PostgreSQL 18 acceptance: SUCCESS.
- Android Preview: SUCCESS; artifact ID `15467131818`, size 60,936,847 bytes, SHA-256 `38bf6354069742d424296f6bc34a23ebb347557841c8dc0981d02289e8cde5a5`.
- Additional Vercel assertion/contract checks remained queued; self-hosted Compose and Neon probes were skipped.
- These are parent-head results only; they do not certify `e9af2f4...`.

## Working ledger

3 CLOSED / 26 PARTIAL / 146 OPEN / 67 BLOCKED = 242 total. Only Section 1 item #3 is CLOSED. Section 1 remains IN PROGRESS. No later section has started.

## Safety

No merge, main write, Production mutation, Neon probe, AWS/provider operation or buyer acceptance was performed.