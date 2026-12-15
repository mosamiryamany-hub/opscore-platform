# SUPPLY_CHAIN_SELECTIVE_HARVEST_COMPLETE

**Date:** 2026-12-15
**Base main:** `24aa95ed5eafc39c5ef26c4dabcfb536a46f0308`
**PR #1039 head:** `ad267b66bb52` (Draft — bulk merge forbidden)

## Summary

- Files changed on #1039 vs merge-base path: 43
- Non-identical vs main tip: 15
- Bulk merge: **REJECTED**
- Migrations 090/092/UI: already on main (blob identity)
- Migration 091 postgres: **MAIN_STRONGER** (150 lines on main vs 144 on branch)
- Service `enterprise-supply-chain.js`: near parity — no wholesale replace
- Tests on branch longer: candidate for a **future independent test-only PR** after behavior proof

## File decisions

| File | Main blob | Branch blob | Decision |
|---|---|---|---|
| `.github/workflows/opscore-customer-demo-neon-migrations.yml` | `c7218f8bb0f8` | `67bb5fe59572` | **DIFF** |
| `backend/docs/TRANSACTION_SCOPE_REVIEW.json` | `130633d5733c` | `40abb0f30f51` | **DIFF** |
| `backend/docs/verification/SIGNED_TENANT_CONTEXT_ROUTE_MANIFEST.json` | `27c4d46d13ef` | `c947c979d4a6` | **DIFF** |
| `backend/scripts/signed-tenant-context-postgres-gate.js` | `2bd6a499454b` | `65dba9e4c093` | **DIFF** |
| `backend/sql/postgres/091_supply_chain_ledger_reservations_serials.sql` | `e1d71dab845d` | `83db88aadecd` | **MAIN_STRONGER** |
| `backend/sql/sqlite/091_supply_chain_ledger_reservations_serials.sql` | `03da4d1da63c` | `e0d7fc96e612` | **BRANCH_CANDIDATE** |
| `backend/src/enterprise-supply-chain.js` | `14cd2d2092e9` | `e05306626503` | **NEAR_PARITY_REVIEW_HUNKS** |
| `backend/src/production-api-route-acceptance-policy.js` | `0fcc765cc489` | `a59b01d62eb1` | **DIFF** |
| `backend/src/server.js` | `f70ce59f1432` | `6a128febf196` | **DIFF** |
| `backend/test/demo-neon-write-gates.test.js` | `da1efad9bd9c` | `4ec32940b0ee` | **DIFF** |
| `backend/test/enterprise-supply-chain.test.js` | `0bf1b31e5e75` | `b045f7a84cba` | **BRANCH_TESTS_LONGER_CANDIDATE** |
| `backend/test/migration-091-ledger-reservations-contract.test.js` | `537787327207` | `a92e21bd051b` | **DIFF** |
| `backend/test/next_value_2026.test.js` | `b16fc4bf3ef5` | `dd6f2d321da2` | **DIFF** |
| `backend/test/production-api-route-acceptance-policy.test.js` | `34971e9907a1` | `37db0b7e796e` | **DIFF** |
| `backend/test/red-team-route-contracts.test.js` | `94c4cec52438` | `8eca6a38626f` | **DIFF** |

## Auto-deploy status

| Check | Result |
|---|---|
| Vercel project `opscore-platform` git `link` | **empty** |
| `gitSource` | **None** |
| Production deployments source | CLI (meta shows repo name string only, no linked Git integration) |
| Classification | **AUTO_DEPLOY_BLOCKED** / **OWNER_INPUT_REQUIRED** (Vercel GitHub App OAuth on Fiber Nexus account) |

CLI production deploys are **not** evidence of Git auto-deploy.

## Mobile commercial / DEVICE_REQUIRED

Items 118, 119, 125–130 remain **DEVICE_REQUIRED** / **OWNER_INPUT_REQUIRED**.
Unsigned iOS archive work and Android preview do **not** close commercial signing.
