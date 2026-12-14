# Branch 163 — closure/team-4-final-20261212

- **Live head:** `a1420fd85e2038a286994065165758108c24bed4` (inventory prefix matches)
- **Main:** `7124c7992e77a95e8ee3d20df51f1be61e7bd766`
- **Ahead/behind:** 2 / 109; **merge base:** `8e64ebef8848aedcb958f9404bd4b5c172676e8b`
- **Files (9):** `.github/workflows/opscore-ci.yml`; `backend/docker-compose.self-hosted.yml`; `backend/docker/Dockerfile`; `backend/test/general_control_1150.test.js`; `backend/test/self_hosted_network_contract.test.js`; `docs/closure/TEAM_4_FINAL_CLOSURE_REPORT_2026-12-12.md`; `docs/self-hosted/RUNTIME_COMPOSE.md`; `observability/scripts/verify-alert-delivery.js`; `observability/test/verify-alert-delivery.test.js`.

## Finding

The only distinct runtime candidate is the Alertmanager delivery verifier. Branch blob `eb3f35600ade030688355f65dac31345ae039338` differs from main blob `a2934cc6f685278b4315421aff937a8a6b447cbb`: branch adds 1–5 bounded attempts, AbortController timeout, bounded backoff, and no retry for 4xx. Its output carefully distinguishes Alertmanager API acceptance from actual channel receipt.

The exact branch head contains four focused tests covering transient retry, retry exhaustion, 4xx no-retry, and timeout. These test source files were fetched and inspected directly from the exact branch head in this continuation. They were **not executed** in this inspection environment. The Team 4 report claims 4/4 focused tests, 7/7 tenant tests, and 12/12 self-hosted contract tests; those remain reported results, not independently rerun evidence. The report also explicitly says no real Telegram/Alertmanager receipt, no Docker CLI, and no production image digest proof.

**Classification:** `BRANCH_UNIQUE_NOT_ON_MAIN` + `NEEDS_RUNTIME_VALIDATION`. This is a focused candidate only, not a certified feature.

**CI:** no workflow run returned for exact head. **External proof:** real Alertmanager channel receipt remains absent. **Decision:** preserve as a review lead; do not claim production delivery.
