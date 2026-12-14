# Branch 168 — fix/acceptance-neon-branch-binding-20261204

- **Live head:** `ba3e1cff99965cc1997fcff64cc6a90906726634` (inventory prefix matches)
- **Main:** `7124c7992e77a95e8ee3d20df51f1be61e7bd766`
- **Ahead/behind:** 2 / 519; **merge base:** `fd6e23cef2e0d779e8810a43e3355c4c5d646b97`
- **Files (2):** `.github/workflows/digital-twin-postgres-live.yml`; `.github/workflows/vercel-deploy.yml`.

## Finding

The branch adds a reusable-workflow input `preview_branch` and passes it as `branch` to `apply-preview-migrations.yml`, binding the migration target to a caller-selected acceptance branch. Main has since evolved the same workflow: its PR head allowlist includes newer branches and the caller/child workflow contracts have moved on. This is a useful contract idea, not a safe workflow replacement.

**Classification:** `PARTIALLY_ON_MAIN` + `NEEDS_DEPENDENCY_ANALYSIS`.

**CI:** OpsCore CI and Vercel SUCCESS. **Local workflow validation:** not run. Future reuse requires comparing current caller inputs, child migration schema, project/parent identity guards, and current allowlist. Do not transplant the historical workflow snapshot.