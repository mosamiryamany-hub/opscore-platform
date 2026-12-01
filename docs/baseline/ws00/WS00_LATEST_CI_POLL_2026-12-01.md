# WS-00 latest CI poll — 2026-12-01

## PR #601 — exact latest head

- Head: `e9af2f452f10a6052a19835401b62327661ad531`; base main; 11 ahead / 0 behind; Draft.
- OpsCore CI run `46608819592`: QUEUED.
- Android Preview run `46608819605`: QUEUED.
- Vercel run `46608819657`: PENDING.
- Release-inventory preview run `46608819589`: PENDING.
- No exact-head PASS is claimed.

The latest release-inventory preview workflow audits backend runtime dependencies (`npm audit --omit=dev`), mobile full/production dependencies, regenerates CycloneDX and license inventory, runs release regression tests, and builds an unsigned non-distributable preview. It uses read-only PR permissions and no secrets.

## Parent head `d78d4c0...` — not current head

- OpsCore CI overall: SUCCESS.
- Verify and CodeQL: SUCCESS.
- Mobile full/production audit: PASS, 0 unaccepted findings each.
- `release-proof.test.js`: 18/18 passed.
- OpsCore isolated PostgreSQL 18/PostGIS/signed-tenant HTTP + Dispatcher Map browser acceptance: SUCCESS.
- Vercel source verification and deploy-bound PostgreSQL 18 acceptance: SUCCESS.
- Android Preview: SUCCESS; artifact ID `15467131818`, SHA-256 `38bf6354069742d424296f6bc34a23ebb347557841c8dc0981d02289e8cde5a5`.
- Additional Vercel assertion/contract checks: QUEUED.
- Self-hosted Compose and Neon PITR/Preview: SKIPPED.

## Repository safety

- Current main remains `c9b3a5cc21990997cfa89a1e8625bb0a1170d076`.
- Current open PR count after closing duplicate docs PR #604: 37.
- PR #603 is the only current WS-00 docs PR; #594, #602 and #604 are closed unmerged.
- No merge, Production mutation, Neon probe, AWS operation or buyer acceptance.
- Working ledger: 3 CLOSED / 26 PARTIAL / 146 OPEN / 67 BLOCKED (242 total). Section 1 remains in progress.