# Branch Harvest Report 006 — audit/ledger-integrity-reclassification-97648d8-20261214

- Branch head / PR #1020 head: `3a48d6192007479500bb268e42c5045239d3f9dc`
- Main comparison SHA: `7124c7992e77a95e8ee3d20df51f1be61e7bd766`
- Merge base / PR base: `97648d84afd360d3e13b17db3595af77fd2dafed`
- Compare: 8 ahead / 11 behind; 2 changed paths.
- PR #1020: closed, not merged; explicitly superseded by PR #1021.
- Whole-branch disposition: `CONFLICT` for the ledger rewrite; `DUPLICATE` relative to branch 007's canonical JSON.

## 1. Changed paths

- `docs/baseline/closure/UNIFIED_CLOSURE_LEDGER_242.json`: modified.
- `docs/baseline/closure/UNIFIED_CLOSURE_LEDGER_242.md`: modified.

No application code, tests, SQL, backend/API, UI, mobile, dependency or runtime configuration is changed.

## 2. Content comparison

The branch JSON blob SHA is `fd12cbd5ce33077f71f1cc73aa5c47cec0581552`. Its parsed item states are 163 CLOSED / 27 PARTIAL / 0 OPEN / 52 BLOCKED. Its JSON content is byte-for-byte identical to branch 007's JSON blob (SHA `fd12cbd5ce33077f71f1cc73aa5c47cec0581552`).

The Markdown projection blob SHA is `c5a7721cf3970d64ea3805b8dde5b6da17a537ff`. It is an earlier projection that removes the explicit “Why the project is NOT commercially closed” explanation, while changing the scoreboard and item rows. Branch 007 restores that commercial non-closure section and becomes the superseding projection.

Current main at `7124c7992e77a95e8ee3d20df51f1be61e7bd766` still has 234 CLOSED / 0 PARTIAL / 0 OPEN / 8 BLOCKED. The branch's proposed pointer refers to older main `97648d84afd360d3e13b17db3595af77fd2dafed`.

## 3. CI and PR

PR #1020 body states: “Superseded by PR #1021 after correcting the Markdown pointer to match the canonical JSON and regenerating the projection using the repository sync contract. No merge.”

Associated runs included OpsCore CI failures (`49219585493`, `49219525025`) and Vercel deploy failures (`49219585541`, `49219525062`); CodeQL, security/observability and mobile residual acceptance runs succeeded. The failing CI evidence prevents treating the branch as a validated replacement.

## 4. Classification and decision

- Ledger state projection: `CONFLICT` with the explicit no-ledger-edit/no-pointer-rebind scope of this task.
- JSON data: `DUPLICATE` of branch 007.
- Markdown: `MAIN_STRONGER` relative to this branch's projection because branch 007 restores the explicit commercial non-closure explanation and matches the same JSON.
- No unique product feature or executable test is present.
- No port or merge is recommended.
- Branch 007 supersedes this branch; candidate for deletion after report 007 and final dependency/evidence sweep are complete. Preserve its SHA and supersession record.
- No ledger file, state, pointer or branch ref was modified by this harvest report.

## 5. Evidence

- [Branch](https://github.com/mosamiryamany-hub/opscore-platform/tree/audit/ledger-integrity-reclassification-97648d8-20261214)
- [Compare](https://github.com/mosamiryamany-hub/opscore-platform/compare/main...audit/ledger-integrity-reclassification-97648d8-20261214)
- [PR #1020](https://github.com/mosamiryamany-hub/opscore-platform/pull/1020)
- [Current main ledger](https://github.com/mosamiryamany-hub/opscore-platform/blob/7124c7992e77a95e8ee3d20df51f1be61e7bd766/docs/baseline/closure/UNIFIED_CLOSURE_LEDGER_242.json)
