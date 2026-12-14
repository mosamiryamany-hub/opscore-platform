# BRANCH_101_REPORT — `docs/commercial-runtime-hold-buyer-2026-11-12`
- **Branch SHA:** `0924441bda174707a3dc1b1b924522995ba79b4e`
- **Main SHA compared:** `7124c7992e77a95e8ee3d20df51f1be61e7bd766`
- **Method:** `git rev-list/log/diff` against `origin/main`; blob equality via `git rev-parse <ref>:<path>`

## Unique commits (summary)
- 0924441b docs(commercial): runtime role audit, HOLD decision, buyer residuals

## Files vs main (merge-base diff interpretation)
- A backend/docs/verification/PRODUCTION_RUNTIME_ROLE_AUDIT.json (NEW vs main)
- A docs/commercial/COMMERCIAL_HOLD_DECISION.md (NEW vs main)
- A docs/commercial/BUYER_RESIDUALS.md (DIFF; branch 1224B vs main 416B — different generation)

## Features / changes
| Feature ID | Title | Classification | Notes |
|---|---|---|---|
| B6-F101-HOLD | Commercial HOLD decision + runtime role audit artifacts | **BRANCH_UNIQUE_NOT_ON_MAIN** | Decision memo and JSON audit not present on main under these paths. |
| B6-F101-RESIDUALS | Buyer residuals doc variant | **PARTIALLY_ON_MAIN** | main has shorter BUYER_RESIDUALS.md; content diverged. |

## Branch classification

Documentation-only branch; unique HOLD decision artifacts remain off main. No product runtime code.

## Tests

No tests were *executed* in this harvest batch (documentation-only mandate). Presence/identity of test files was verified via git object comparison only.

## Risks / dependencies

See batch-level DEPENDENCIES_AND_RISKS.md.
