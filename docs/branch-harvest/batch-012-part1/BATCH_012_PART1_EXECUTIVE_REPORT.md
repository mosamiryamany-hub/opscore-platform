# Batch 012 — Part 1 Executive Report (221–230)

**10/10 individual reports published.**

- Main baseline: `7124c7992e77a95e8ee3d20df51f1be61e7bd766`.
- Classification summary: `MAIN_STRONGER=4`, `DUPLICATE=2`, `DOCS_ONLY=1`, `HISTORICAL_ONLY/CONFLICT=3`.
- `UNIQUE_COMPLETE=0`, `UNIQUE_PARTIAL=0`, `BRANCH_STRONGER=0`.

## Main findings

1. Branch 222's migration numbering, no-hidden-failure, privilege-review and migration 085 artifacts are present on main; main's schema constraint parser is stronger because it handles nested parentheses and strips comments before parsing.
2. Branch 224's webhook receiver HMAC-SHA256 verification and anti-replay tests are byte-identical to main.
3. Branch 227 removes the CodeQL Advanced Setup guard from SARIF upload; main retains the guard and is safer.
4. Branch 228's source-level suppression test is byte-identical to main. Main avoids requiring already-suppressed findings to appear in diff-informed SARIF, preventing false failures.
5. Branch 229's workflow is byte-identical to main.
6. Branch 230's rclone path correction is present on main, whose DR workflow has broader push/path triggers.

The remaining branches are documentation or historical ledger snapshots. No product feature is missing from main.
