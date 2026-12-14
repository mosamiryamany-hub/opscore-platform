# BRANCH_151_REPORT — `security/strict-github-oidc-host-allowlist-2026-11-13`

- **Live SHA:** `5f769eb2a0966fb9e9faf9fcff5def84d594b52f`
- **Inventory prefix:** `5f769eb2a096` (match=True)
- **Main SHA:** `7124c7992e77a95e8ee3d20df51f1be61e7bd766`
- **Ahead/Behind:** 3 / 1136
- **Unique commits:** 3

## Commits (unique vs main)
- `5f769eb2` ci: run PostgreSQL acceptance for OIDC security changes
- `132134e9` test(security): reject unlisted GitHub OIDC subdomains
- `e4ef6b8b` fix(security): enforce explicit GitHub OIDC host allowlist

## Files (merge-base diff vs main)
- **DIFF** `M` `.github/workflows/digital-twin-postgres-live.yml`
- **DIFF** `M` `backend/test/request-vercel-trusted-oidc.test.js`
- **DIFF** `M` `scripts/request-vercel-trusted-oidc.js`

## Features

| ID | Title | Classification | Notes |
|---|---|---|---|
| F-008-11 | Strict GitHub OIDC host allowlist | **MAIN_STRONGER** | opscore-ci.yml on branch is tiny (3075B) vs main 25802B—stale CI snapshot, not stronger. |

## Tests

Test *execution* not run (docs-only mandate). File presence/identity verified via git blobs only.
