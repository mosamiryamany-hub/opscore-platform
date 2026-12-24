# OpsCore Web client source delivery

## Source pin
- Reference branch: `main`
- Reference commit: `5af433410e93f4b7cfd731f08532fd00c2c39111`
- Reference commit is GitHub-verified as signed.
- Delivery branch: `delivery/web-client-source-20261224`
- Delivery branch is isolated from `main`; no production deployment or database operation is part of this task.

## Intended delivery scope
The customer package is Web-only: Vercel/API entrypoint, backend runtime, web assets, required SQL/contracts/configuration, dependency manifests and customer setup documentation. Exclude Android/iOS, tests, CI workflows, evidence packs, operational reports, owner account data and credentials.

## Verified repository findings
- Repository tree at the pinned source commit contains 2,202 entries.
- The Web entrypoint is `api/index.js`; Vercel serves `backend/web` and includes `backend/**` for the API function.
- Runtime package engines require Node.js `>=22.23.4 <23`.
- Root package is private and marked `UNLICENSED`; backend package is currently marked `private: false` and `UNLICENSED`. Confirm the commercial license/transfer terms before customer redistribution.
- `backend/.env.example` explicitly describes SQLite as local development/evaluation only and states provider-neutral self-hosted Production is not yet qualified. It requires customer-owned PostgreSQL and independently provisioned credentials for a production deployment.
- `backend/config/neon-production-identity.json` contains owner Production Neon project/branch/database identifiers. This file is not a credential, but it is owner-specific infrastructure metadata and must be excluded or replaced with a customer-neutral template in the buyer package.
- `vercel.json` is configured for the current repository deployment model; customer-owned Vercel deployment configuration must be reviewed separately rather than assuming it is plug-and-play.

## Delivery gate — NOT COMPLETE
The branch still contains the full source tree plus this status document. No filtered export has been committed. No complete content-level secret scan, license review, clean-room install, customer-database qualification, or final ZIP checksum has been produced. Therefore this branch archive is NOT approved for customer distribution.

## Required before handoff
1. Produce a filtered Web-only source tree and remove owner-specific infrastructure identifiers and all credentials.
2. Review all retained files, including nested backend assets, for secrets, customer/owner data, private endpoints and non-transferable material.
3. Resolve the commercial license/redistribution terms for the buyer.
4. Provide a customer-specific PostgreSQL schema/migration setup and environment template; do not reuse owner Production data or secrets.
5. Run clean dependency installation and a clean-room startup/acceptance test against a customer-owned database and customer-owned provider credentials.
6. Create the ZIP from the verified filtered tree and record SHA-256 plus an exact file manifest.

No claim of completion may be made until all gates above pass.
