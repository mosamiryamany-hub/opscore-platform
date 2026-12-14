# Branch Harvest Report 020 — chore/rebind-mobile-selfhosted-ledger-20261212

- Head / PR #935: `f085097248e18cb178c2ccf114b46e354256d3ca`
- Main comparison SHA: `7124c7992e77a95e8ee3d20df51f1be61e7bd766`
- Merge base / PR base: `a23b1f561cfca990308b358ec8003c45dab2c131`
- Compare: 6 ahead / 111 behind; 3 changed paths.
- PR #935: closed, not merged; body says superseded and closed without merge.
- Whole branch: `MAIN_STRONGER` / `DUPLICATE`; unique workflow acceptance behavior is present in current main, ledger snapshot is stale.

## 1. Changed paths

| Path | Branch change | Current main |
|---|---|---|
| `.github/workflows/opscore-ci.yml` | modified, +43/-4 | Contains the buyer-facing `./install.sh` clean-VM path and real app/DB named-volume recreation assertions; current version has evolved workflow conditions and slightly adjusted command text. |
| `docs/baseline/closure/UNIFIED_CLOSURE_LEDGER_242.json` | modified, +60/-60 | Stale branch snapshot: 182 CLOSED / 20 PARTIAL / 0 OPEN / 40 BLOCKED, pointer `a23b1f56...`. |
| `docs/baseline/closure/UNIFIED_CLOSURE_LEDGER_242.md` | modified, +17/-15 | Stale Markdown projection of the same historical ledger snapshot. |

No Android/iOS source, API, SQL migration or product service implementation changed in this PR.

## 2. Workflow feature comparison

The branch adds:
- Run the buyer-facing `./install.sh` entrypoint on a clean GitHub-hosted VM, rather than invoking Compose directly.
- Create an attachment sentinel, force-recreate the app container, and assert the sentinel survives.
- Create a PostgreSQL persistence probe, force-recreate the DB container, and assert the row survives.
- Preserve the existing health gate and cleanup.

Current main `.github/workflows/opscore-ci.yml` contains all three substantive acceptance behaviors: buyer-facing installer invocation, app volume recreation check and PostgreSQL named-volume recreation check. The main workflow has since evolved; the relevant steps are present with slightly different line offsets/escaping and updated surrounding conditions. Therefore there is no missing feature to port from this branch.

PR #935 itself states that the only reusable workflow changes were reconciled into main through PR #960 at `27796f61d9563c629b1590499be94eb2568a4b46`. PR #960 merged the Team 1 evidence reconciliation and acceptance artifacts. Current main is 111 commits beyond the old branch merge base.

## 3. Ledger / evidence boundary

The branch's ledger count 182 CLOSED / 20 PARTIAL / 40 BLOCKED and pointer `a23b1f56...` are stale relative to current main (234 CLOSED / 8 BLOCKED). PR #935 explicitly says its item 82/83/85/86 status changes were stale relative to the canonical ledger and were not merged. Do not reuse those status claims.

## 4. CI evidence

PR-head runs:
- Section 7 Mobile Residual Acceptance `48953504493`: success.
- Closure Security and Observability `48953504504`: success.
- CodeQL `48953504492`: success.
- OpsCore CI `48953504527`: failure.
- Vercel deploy `48953504617`: failure.

The branch's workflow acceptance behavior is retained in main, but its PR-head CI was not all green. The later main workflow is the authoritative implementation and must be validated on its own head.

## 5. Decision

- Buyer installer + app/DB volume persistence checks: `MAIN_STRONGER` (equivalent behaviors are present in current main's evolved workflow).
- Ledger snapshot: `DUPLICATE`/obsolete and not to be ported.
- No product feature needs to be copied from this branch.
- Deletion: candidate after confirming no external workflow/automation/recovery references remain; preserve PR #935, PR #960 and exact test history.
- No ledger changes, pointer rebinds or branch deletion were performed.

## 6. Evidence

- [Branch](https://github.com/mosamiryamany-hub/opscore-platform/tree/chore/rebind-mobile-selfhosted-ledger-20261212)
- [Compare](https://github.com/mosamiryamany-hub/opscore-platform/compare/main...chore/rebind-mobile-selfhosted-ledger-20261212)
- [PR #935](https://github.com/mosamiryamany-hub/opscore-platform/pull/935)
- [Superseding/merged PR #960](https://github.com/mosamiryamany-hub/opscore-platform/pull/960)
- [Current main OpsCore CI workflow](https://github.com/mosamiryamany-hub/opscore-platform/blob/7124c7992e77a95e8ee3d20df51f1be61e7bd766/.github/workflows/opscore-ci.yml)
