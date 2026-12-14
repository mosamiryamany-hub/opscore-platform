# BRANCH_144_REPORT — `fix/production-hold-staged-gate-20261115`

- **Live SHA:** `32f2e358959129ddeb1fefd0876bacc71d4d116e`
- **Inventory prefix:** `32f2e3589591` (match=True)
- **Main SHA:** `7124c7992e77a95e8ee3d20df51f1be61e7bd766`
- **Ahead/Behind:** 3 / 1103
- **Unique commits:** 3

## Commits (unique vs main)
- `32f2e358` test(release): prevent premature release verified flag
- `f0f1f01d` fix(release): publish verified flag only after behavioral evidence
- `e5b5f1c1` fix(release): open staged production only after certified gates

## Files (merge-base diff vs main)
- **DIFF** `M` `.github/workflows/vercel-deploy.yml`
- **DIFF** `M` `backend/test/vercel-deploy-hold-gate.test.js`

## Features

| ID | Title | Classification | Notes |
|---|---|---|---|
| F-008-04 | Production hold staged release gate | **MAIN_STRONGER** | vercel-deploy.yml main 101597B vs branch 30013B; hold-gate test main much larger. |

## Tests

Test *execution* not run (docs-only mandate). File presence/identity verified via git blobs only.
