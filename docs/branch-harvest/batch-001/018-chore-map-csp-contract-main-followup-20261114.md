# Branch Harvest Report 018 — chore/map-csp-contract-main-followup-20261114

- Branch head / PR #93 head: `9188379f71cf31463d2cbd1a6d6704833c1dfbee`
- Main comparison SHA: `7124c7992e77a95e8ee3d20df51f1be61e7bd766`
- Merge base: `f435edef953f1c57b7ebad745a77a5e2dc8b1fb4`
- Compare: 2 ahead / 1,116 behind; 2 modified paths.
- PR #93: closed unmerged; superseded by PR #96.
- PR #96: merged at `51c55fbba21fd06c871bab7efbc83cfe24d9a079`.
- Whole-branch classification: `DUPLICATE`.

## 1. Changed files

- `backend/test/geomap.test.js`: adds a CSP-safe default regression test.
- `backend/web/map-config.js`: clarifies that external tile providers remain disabled until both buyer configuration and exact CSP origin approval exist.

Current main contains the map-config behavior and the exact CSP test. The current main map test SHA is `70a16b5d33b473ac8ceb7de8906857928fc53475`; it contains the added test. Current main map-config blob is identical to the equivalent branch change (SHA `48293965dca906e648ea9cd3afb9c83d13d9f12f`).

## 2. PR replacement and verification

PR #93 was explicitly superseded by PR #96. PR #96 merged and states:
- external licensed tile providers remain disabled by default;
- public map config contains no external tile origin by default;
- external providers require exact matching CSP `img-src` origin and explicit buyer configuration/approval;
- same-origin proxy mode remains safe and needs no external CSP allowlist.

PR #96 head `aafa132fb733aae18082610762d42b5bf1216a9e` had:
- OpsCore CI run `43571488664`: success.
- Digital Twin PostgreSQL 18 isolated RLS/HTTP acceptance `43571488626`: success.
- Vercel deploy `43571488791`: success.

## 3. Decision

- Classification: `DUPLICATE`; all substantive test/config changes are on main through PR #96.
- No unique feature or port required.
- Deletion candidate after final dependency sweep; retain the PR #93 → #96 supersession chain.
- No product code, ledger file, pointer or branch ref was changed by this report.

Evidence: [branch](https://github.com/mosamiryamany-hub/opscore-platform/tree/chore/map-csp-contract-main-followup-20261114) · [PR #93](https://github.com/mosamiryamany-hub/opscore-platform/pull/93) · [merged PR #96](https://github.com/mosamiryamany-hub/opscore-platform/pull/96) · [compare](https://github.com/mosamiryamany-hub/opscore-platform/compare/main...chore/map-csp-contract-main-followup-20261114)
