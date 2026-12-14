# BRANCH_120_REPORT — `feat/postgres-large-data-deadlock-gate`
- **Branch SHA:** `fa5319bba20ab1f5a12e0bbe8a6f69daac08651f`
- **Main SHA compared:** `7124c7992e77a95e8ee3d20df51f1be61e7bd766`
- **Method:** `git rev-list/log/diff` against `origin/main`; blob equality via `git rev-parse <ref>:<path>`

## Unique commits (summary)
- add large-data deadlock gate
- bigint cast fix
- merge commits

## Files vs main (merge-base diff interpretation)
- postgres-large-data-deadlock.test.js FULLY_ON_MAIN
- assorted verification JSON/sha DIFF (generated artifacts)

## Features / changes
| Feature ID | Title | Classification | Notes |
|---|---|---|---|
| B6-F120-DEADLOCK | PostgreSQL large-data deadlock gate (item 47) | **FULLY_ON_MAIN** | Test file blob-identical; other diffs are regenerated manifests/hashes. |

## Branch classification

Gate test on main; ignore artifact churn.

## Tests

No tests were *executed* in this harvest batch (documentation-only mandate). Presence/identity of test files was verified via git object comparison only.

## Risks / dependencies

See batch-level DEPENDENCIES_AND_RISKS.md.
