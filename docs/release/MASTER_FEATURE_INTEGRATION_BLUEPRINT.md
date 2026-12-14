# MASTER_FEATURE_INTEGRATION_BLUEPRINT

**Updated:** 2026-12-14 · Master Execution Order V3

## Baseline

- Previous aligned SHA: `7124c7992e77a95e8ee3d20df51f1be61e7bd766`
- Current main after #1044: `c8ac94786b8b4d94bb814f976a42c14ba0d0146b`

## Integration order (active)

1. #1044 signed-context — DONE (merged)
2. Republish Vercel production from `c8ac94786b8b4d94bb814f976a42c14ba0d0146b` after smoke
3. #1032 — rebase on main; fix ExpoLocation concurrency; fix reproducible SBOM; re-run iOS archive + vercel verifies
4. #1039 — file-level selective harvest only (not bulk 122 commits)
5. Freeze FINAL_RELEASE_SHA only after mobile CI gates and required product tests
6. DEVICE_REQUIRED / owner signing remain external

## Rules

- Do not re-implement features already blob-identical on main
- No bulk merge of #1039
- No ledger status games as substitute for product evidence
- CLI deploy is not proof of Git auto-deploy
