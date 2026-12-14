# BRANCH_152_REPORT — `team-1/security-database-closure-main-20261211`

- **Live SHA:** `4880f9320c635290d385692ca09a701be7f59266`
- **Inventory prefix:** `4880f9320c63` (match=True)
- **Main SHA:** `7124c7992e77a95e8ee3d20df51f1be61e7bd766`
- **Ahead/Behind:** 3 / 167
- **Unique commits:** 3

## Commits (unique vs main)
- `4880f932` test(db): exclude extension-owned relations from application ownership gate
- `775cd82b` fix(db): verify HMAC RLS contract as dedicated owner role
- `4ccc2155` fix(security): harden HMAC key RLS and run Team-1 PG18 acceptance

## Files (merge-base diff vs main)
- **DIFF** `M` `.github/workflows/digital-twin-postgres-live.yml`
- **SAME** `A` `backend/sql/postgres/086_hmac_key_table_force_rls.sql`
- **SAME** `A` `backend/test/team1_item14_pool_poison_realpg.test.js`
- **DIFF** `A` `backend/test/team1_item15_crash_mid_bind_realpg.test.js`
- **SAME** `A` `backend/test/team1_item26_public_execute_catalog_realpg.test.js`
- **SAME** `A` `backend/test/team1_item29_hmac_key_lifecycle_realpg.test.js`
- **SAME** `A` `backend/test/team1_item40_fk_integrity_realpg.test.js`
- **SAME** `A` `backend/test/team1_item42_ownership_contract_realpg.test.js`
- **DIFF** `M` `tests/self-hosted-local-acceptance.sh`

## Features

| ID | Title | Classification | Notes |
|---|---|---|---|
| F-008-12 | Team-1 security database closure gates | **FULLY_ON_MAIN** | privilege-review-gate.js identical size/identity among SAME files; residual DIFF docs/workflow noise. |

## Tests

Test *execution* not run (docs-only mandate). File presence/identity verified via git blobs only.
