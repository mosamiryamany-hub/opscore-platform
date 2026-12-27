# RELEASE MANIFEST — OpsCore client clean delivery

- Product: OpsCore Enterprise (backend + web + Android/iOS mobile source)
- Version: 0.11.62
- Delivery branch: `release/client-clean-delivery-20261225`
- Source branch: `fix/login-field-css-collision-20261225` @ `7d1e541d9c9231824e8f457f5951fd7287f0d2cd`
- Payload content binding (before this manifest revision): commit `f97da58745626808eaa6093e32c2c6bf8f654d28` — tree `23d07953bc0dbf709d79db64f3d8bb58655628ae`
- Tracked files in the bound tree: 1472 (includes the prior manifest revision)
- Archive format: ZIP without `.git` and without `node_modules`

## What this package contains

Backend (server, SQL migrations for PostgreSQL and SQLite, web UI assets, scripts), complete Android/iOS Expo mobile source, buyer build handoff (`mobile/BUILD.md`), SDK, API, observability, deployment and infrastructure files, Ops assets, `install.sh`, `vercel.json`, all six independent package manifests/lockfiles, client installation/operation/backup/deployment documentation, and the acceptance test suite.

## What was removed from this branch (internal only)

- The internal `backend/test/unified-closure-ledger-parity.test.js` check is excluded from the customer delivery tree together with its canonical closure ledger JSON; that parity check remains a source-repository closure concern, not a buyer-package acceptance requirement.

`.github/` (internal CI), `evidence-pack/` (historical evidence), internal closure/verification records and internal backend docs — except `backend/docs/verification/SIGNED_TENANT_CONTEXT_ROUTE_MANIFEST.json`, which is a runtime/test fixture required by `backend/test/production-hold.test.js`.

## Corrections made on the delivery branch

- Added `mobile/BUILD.md` with buyer-side EAS/local Android and iOS build commands, signing custody boundaries and a native release acceptance checklist; linked it from `mobile/README.md`.
- Added `docs/self-hosted/RUNTIME_COMPOSE.md`, the missing Compose runtime guide referenced by `backend/docker-compose.self-hosted.yml`.
- Corrected the installer and both self-hosted acceptance scripts to use the environment template that is actually shipped at `docs/env.self-hosted.example`. The previous `docs/self-hosted/env.self-hosted.example` path did not exist in the delivery tree and would prevent a fresh installer run.
- Documented the isolated self-hosted migration-role contract: authenticate as `opscore_migrator`, then `SET ROLE neondb_owner`; the runtime account receives no elevated membership. This local Compose contract must not be copied into a managed Production database without separate privilege approval.

## Verification status — evidence must be refreshed after the package-path correction

| Check | Current recorded status |
|---|---|
| Root + Backend `npm ci`, server start, `/api/health` 200 and `/api/verify/release` 200 | PASS on the prior clean source tree at `96fbe8a29a9fce9c1afe12db619fe2a842c6425e`; rerun after the delivery-branch corrections is required |
| Mobile `npm ci` | Previously reported PASS; Android/iOS Release builds are NOT TESTED |
| Bootstrap/login/session | Earlier successful contract run was recorded; later login attempt without a seeded user returned 401. A bootstrap payload missing `orgName` or `password` returns 422 by design. Re-run with the complete documented contract on the final delivery tree |
| `backend/test/production-hold.test.js` | Source currently declares 17 tests. The older 16/16 manifest result is stale; execution on the final delivery tree is NOT TESTED |
| Secret scan | Previously reported 0 credential/private-key matches; rerun after final packaging is required |
| PostgreSQL migration chain | NOT PASSED in the reported manual environment: 0 migrations applied. Use the shipped Compose role bootstrap on a disposable PostgreSQL 18 host and verify the complete receipt/postconditions |
| Docker self-hosted acceptance | NOT TESTED in the reported environment (Docker bridge creation lacked host network capability) |
| Vercel deployment from this tree | NOT TESTED; no deployment was initiated |
| Update/reinstall path | NOT TESTED |
| Literal extraction of the final ZIP into an empty directory | NOT TESTED |
| Android and iOS release builds/signing | NOT TESTED |

No NOT TESTED or NOT PASSED item is counted as PASS. The documentation/path corrections above have been committed, but the test suites have not been executed in this session. The mobile guide documents the build path only; no Android/iOS native build was run in this session.

## Bootstrap contract

The bootstrap endpoint requires the complete documented contract: `orgName`, `email`, and `password` (minimum 12 characters). Missing required fields are rejected with HTTP 422 `INVALID_BOOTSTRAP` by design. A login test requires an existing owner account; an empty database is not evidence of a login regression.

## Known retained vendor deployment constants (disclosed)

Six delivered files still contain this vendor's own production identity values (`opscore-platform.vercel.app`, project/team/account identifiers) as hard guards, not as credentials and not as secrets:

- `backend/src/production-hold.js`
- `backend/src/release-proof.js`
- `backend/scripts/lib/production-deployment-identity.js`
- `backend/scripts/collect-production-session-isolation.js`
- `backend/scripts/record-deployment-release-evidence.js`
- `backend/scripts/signed-tenant-context-postgres-gate.js`

A buyer self-hosting under a different origin must replace these constants (or run in self-hosted proof mode, `OPSC_RELEASE_PROOF_MODE=self-hosted`). These constants are not credentials. The secret-scan claim above is historical and must be rerun against the final archive.
