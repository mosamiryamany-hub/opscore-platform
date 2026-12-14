# BRANCH_147_REPORT — `fix/runtime-postgres-tls-proof-2026-11-21`

- **Live SHA:** `e6c9bfd7aebe79954bbe78dd58e6c40ff7917d2e`
- **Inventory prefix:** `e6c9bfd7aebe` (match=True)
- **Main SHA:** `7124c7992e77a95e8ee3d20df51f1be61e7bd766`
- **Ahead/Behind:** 3 / 751
- **Unique commits:** 3

## Commits (unique vs main)
- `e6c9bfd7` fix(security): make release-proof diagnostic failure explicit
- `4e092cf5` test(security): expect concealed denial for unauthorized TLS probe methods
- `04ab5710` fix(security): bind TLS evidence to application PostgreSQL worker connection

## Files (merge-base diff vs main)
- **DIFF** `M` `backend/src/pg-database-sync.js`
- **DIFF** `M` `backend/src/pg-sync-worker.js`
- **DIFF** `M` `backend/src/production-database-identity-route.js`
- **DIFF** `M` `backend/src/server.js`
- **DIFF** `M` `backend/test/pg-sync-worker-tenant-context-local.test.js`
- **DIFF** `M` `backend/test/production-database-identity-preflight.test.js`
- **DIFF** `M` `backend/test/production-database-identity-route.test.js`

## Features

| ID | Title | Classification | Notes |
|---|---|---|---|
| F-008-07 | Runtime PostgreSQL TLS proof | **MAIN_STRONGER** | postgres.js main larger (+2236B); branch is older TLS proof tip. |

## Tests

Test *execution* not run (docs-only mandate). File presence/identity verified via git blobs only.
