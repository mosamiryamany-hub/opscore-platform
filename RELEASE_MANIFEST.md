# RELEASE MANIFEST — OpsCore client clean delivery

- Product: OpsCore Enterprise (backend + web + mobile source)
- Version: 0.11.62
- Delivery branch: `release/client-clean-delivery-20261225`
- Source branch: `fix/login-field-css-collision-20261225` @ `7d1e541d9c9231824e8f457f5951fd7287f0d2cd`
- Content binding: commit `cce12dbbdc4ff05f51f3c0934fa15615c569ac5e` — tree `cd00aa936692a61840d26d27af50bfdce7523c07`
- Tracked files in this manifest's tree: 1469
- Archive format: ZIP without `.git` and without `node_modules`

## What this package contains

backend (server, SQL migrations for PostgreSQL and SQLite, web UI assets, scripts), mobile (Android/iOS source), sdk, api, observability, deploy, infra, ops, install.sh, vercel.json, the six independent lockfiles, the client documentation set (installation, operation, backup, deployment) and the acceptance test suite.

## What was removed from this branch (internal only)

`.github/` (internal CI), `evidence-pack/` (historical evidence), internal closure/verification records and internal backend docs — except `backend/docs/verification/SIGNED_TENANT_CONTEXT_ROUTE_MANIFEST.json`, which is a RUNTIME/TEST fixture required by the delivered gate test `backend/test/production-hold.test.js`.

## Verification recorded for this tree

| Check | Result |
|---|---|
| `POST /api/v1/auth/bootstrap` with the documented contract (`orgName`, `email`, `password` ≥ 12 chars) | HTTP 201, org + owner user created |
| `POST /api/v1/auth/login` | HTTP 200, session cookie issued |
| `GET /api/v1/me` with session | HTTP 200, user + organization + role `owner` |
| `backend/test/production-hold.test.js` | 16 tests, 16 pass, 0 fail |
| Secret scan of delivered tree | 0 matches (no provider keys, no private keys) |

Bootstrap contract note: a payload missing `orgName` or `password` is rejected with HTTP 422 `INVALID_BOOTSTRAP` by design (`backend/src/store.js`, `bootstrap()`).

## Not verified in this package (do not read as passed)

- PostgreSQL migration chain executed against this tree
- Docker self-hosted profile
- Vercel deployment from this tree
- Update / reinstall path
- Literal extraction of the archive into an empty directory

## Known retained vendor deployment constants (disclosed)

Six delivered files still contain this vendor's own production identity values (`opscore-platform.vercel.app`, project/team/account identifiers) as hard guards, not as credentials and not as secrets:

- `backend/src/production-hold.js`
- `backend/src/release-proof.js`
- `backend/scripts/lib/production-deployment-identity.js`
- `backend/scripts/collect-production-session-isolation.js`
- `backend/scripts/record-deployment-release-evidence.js`
- `backend/scripts/signed-tenant-context-postgres-gate.js`

A buyer self-hosting under a different origin must replace these constants (or run in self-hosted proof mode, `OPSC_RELEASE_PROOF_MODE=self-hosted`). No API key, token, password or private key is present anywhere in the delivered tree.
