# Branch Harvest Report 007 — audit/ledger-integrity-reconciliation-final-20261214

- Branch head / PR #1021 head: `172ef331bad912f59ac6e025ca97e8f07210a07d`
- Main comparison SHA: `7124c7992e77a95e8ee3d20df51f1be61e7bd766`
- Merge base / PR base: `97648d84afd360d3e13b17db3595af77fd2dafed`
- Compare: 9 ahead / 11 behind; 2 changed paths.
- PR #1021: closed, not merged; explicitly superseded by PR #1022.
- Whole-branch disposition: `CONFLICT` for the ledger rewrite; `DUPLICATE` relative to branch 005's JSON and Markdown projection.

## 1. Changed paths

- `docs/baseline/closure/UNIFIED_CLOSURE_LEDGER_242.json`: modified.
- `docs/baseline/closure/UNIFIED_CLOSURE_LEDGER_242.md`: modified.

No application code, test, SQL, backend/API, UI, mobile, dependency or runtime configuration is changed.

## 2. Content comparison

The branch JSON blob SHA is `fd12cbd5ce33077f71f1cc73aa5c47cec0581552`, byte-for-byte identical to branch 006's JSON. Its proposed counts are 163 CLOSED / 27 PARTIAL / 0 OPEN / 52 BLOCKED, compared with current main's 234 CLOSED / 0 PARTIAL / 0 OPEN / 8 BLOCKED.

The Markdown projection blob SHA is `4b090e6405ff3483254f7f7b69121ff23b1ffb08`. It restores the explicit commercial non-closure explanation that was absent from branch 006. It is byte-for-byte identical to branch 005's Markdown projection.

The JSON and Markdown projection are internally aligned to the proposed older pointer `97648d84afd360d3e13b17db3595af77fd2dafed`, not current batch main `7124c7992e77a95e8ee3d20df51f1be61e7bd766`.

## 3. PR and CI

PR #1021 body says it was superseded by PR #1022, which restores the explicit commercial non-closure section while preserving canonical JSON/Markdown parity. No merge.

Associated OpsCore CI runs `49219815619` and `49219797080` failed; Vercel deploy runs `49219815447` and `49219797037` failed. CodeQL, security/observability and mobile residual acceptance runs succeeded. The branch is not a validated current-main ledger replacement.

## 4. Classification and decision

- Proposed ledger reclassification and pointer change: `CONFLICT` with this task's no-ledger-edit/no-pointer-rebind rule.
- JSON: `DUPLICATE` of branch 006.
- Markdown: `MAIN_STRONGER` than branch 006 because it restores the commercial non-closure explanation; identical to branch 005's Markdown.
- No product implementation or unique test is present.
- No port/merge is recommended under this task.
- Branch 005 supersedes branch 007's projection with additional item-level evidence changes and a focused test change; branch 007 is a deletion candidate only after the final dependency/evidence sweep and after preserving this report.
- No ledger file, state, pointer or branch ref was modified by this harvest report.

## 5. Evidence

- [Branch](https://github.com/mosamiryamany-hub/opscore-platform/tree/audit/ledger-integrity-reconciliation-final-20261214)
- [Compare](https://github.com/mosamiryamany-hub/opscore-platform/compare/main...audit/ledger-integrity-reconciliation-final-20261214)
- [PR #1021](https://github.com/mosamiryamany-hub/opscore-platform/pull/1021)
- [Superseding PR #1022](https://github.com/mosamiryamany-hub/opscore-platform/pull/1022)
- [Current main ledger](https://github.com/mosamiryamany-hub/opscore-platform/blob/7124c7992e77a95e8ee3d20df51f1be61e7bd766/docs/baseline/closure/UNIFIED_CLOSURE_LEDGER_242.json)
