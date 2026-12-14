# Branch 168 — fix/acceptance-neon-branch-binding-20261204

- **Live head:** `ba3e1cff99965cc1997fcff64cc6a90906726634` (inventory prefix matches)
- **Main:** `7124c7992e77a95e8ee3d20df51f1be61e7bd766`
- **Ahead/behind:** 2 / 519; **merge base:** `fd6e23cef2e0d779e8810a43e3355c4c5d646b97`
- **Files (2):** `.github/workflows/digital-twin-postgres-live.yml`; `.github/workflows/vercel-deploy.yml`.

## Finding

The branch adds `workflow_call.inputs.preview_branch` to `.github/workflows/digital-twin-postgres-live.yml`, forwards it to `apply-preview-migrations.yml` as the child `branch`, and updates the `vercel-deploy.yml` caller to choose:
- PR event: `br-muddy-pine-bbrexgxx`
- non-PR event: `br-proud-salad-bcshhdap`

Main has since changed this contract deliberately: the reusable workflow no longer declares `preview_branch`; the caller omits that input; the child branch is pinned to `br-muddy-pine-bbrexgxx`; and the main workflow's PR-head allowlist has expanded to include later eligible branches. The branch's own reusable workflow also retains a narrower PR-head allowlist, so adding a parameter alone does not make arbitrary PR heads eligible.

This is a real historical workflow-contract delta, but not a safe standalone feature transplant. Any reuse must reconcile caller event selection, eligible PR-head allowlist, target branch identity, child workflow schema, and Neon project/parent/readiness guards together.

**Classification:** `PARTIALLY_ON_MAIN` + `NEEDS_DEPENDENCY_ANALYSIS`.

**CI:** OpsCore CI and Vercel SUCCESS. **Local workflow validation:** not run. **Decision:** do not transplant the historical workflow snapshot or only its input declaration.
