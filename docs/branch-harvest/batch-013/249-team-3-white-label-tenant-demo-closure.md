# Branch 249 — team-3/white-label-tenant-demo-closure

- Batch: 013 · Main baseline: `7124c7992e77a95e8ee3d20df51f1be61e7bd766`
- Head: `5197dd3a0f43d52aba5f81790dac51b561b1a134` · Ahead/behind: **1 / 169** · 3 changed paths.
- Exact-head runs: #48671652806 S3-S5 PostgreSQL 18/self-hosted acceptance SUCCESS; #48671652761 OpsCore CI SUCCESS; #48671652975 Vercel deploy SUCCESS.
- **Classification corrected after direct current-main blob comparison: MAIN_STRONGER / SUPERSEDED.**

## Direct path comparison

All three branch-added/changed paths exist on current main:
1. `backend/test/team3_white_label_demo_contract.test.js` — branch blob `f4b04fd562571394e7049892de0f3711941f695d`; main blob `daa83974df14248132a7bb19e24117ef8e243d10`. The branch test asserts repository-global branding and identical branding across two client contexts. Main replaces that outdated contract with tenant-scoped branding resolution through authenticated organization context (`loadTenantBranding`), including separate org-alpha/org-beta values, invalid-map fail-closed behavior, and client retrieval from `/api/v1/me` rather than public health.
2. `docs/team-3/TEAM3_EVIDENCE.md` — byte-identical on branch and main (blob `8b29391f4a6bfdc498b76564cafc2af68da7d491`).
3. `docs/team-3/WHITE_LABEL_TENANT_DEMO_MATRIX.md` — main is a later, materially updated matrix. Main records PRs #858/#868 tenant-scoped branding implementation, the current PostgreSQL 18 Tenant A/B evidence, and remaining DNS/TLS, notification fixture, buyer/device and migration-drift limits. The branch matrix still describes branding as repository-global and PR #497 as unmerged; it is stale.

The branch's evidence document remains useful historical evidence, but its test and matrix are superseded by current main. Branch CI success does not establish external buyer acceptance, DNS/TLS ownership or production branding certification.

## Decision

**MAIN_STRONGER / SUPERSEDED.** No code or test transplant. Keep only as historical provenance until the global PR/workflow/evidence dependency sweep is complete. Not deletion-approved in this pass. No main, PR, deployment or closure-ledger changes were made.
