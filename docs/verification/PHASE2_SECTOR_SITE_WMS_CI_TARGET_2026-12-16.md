# Phase 2 CI target — 2026-12-16

Code snapshot reviewed for this manifest: `42832144071ad519964ac60d8a3dbd84eb81ac5b` (the documentation update itself creates a subsequent branch commit; all gates must run against that final head).

Branch: `security/persisted-sector-site-authorization-20261216`  
PR: #1104 (Draft)  
Base: `main`

## Focused tests required
- `node --test backend/test/sector-authorization-schema.test.js backend/test/sector-authorization.test.js backend/test/sector-authorization-postgres-migration.test.js backend/test/supply-chain-error-map.test.js`
- `node --test backend/test/supply-chain-http.test.js`
- Full repository OpsCore CI regression suite.

## Assertions represented by the tests
- Schema 36 creates persisted tenant/sector/site grants and explicit WMS binding columns.
- Grant lifecycle denies ungranted sites and applies revocation on the next authorization check.
- A sector-wide grant authorizes sector-level operations only; site-scoped warehouse access requires an exact-site grant.
- Legacy warehouse and item records remain unassigned until explicit, audited admin mapping.
- HTTP flow requires tenant sector/site setup and membership grants before WMS operations.
- API-key principals are denied by the WMS session gate and the denial is recorded.
- A tenant-enabled sector without a membership grant is denied.
- A client-supplied organization identifier cannot replace the authenticated tenant.
- A revoked site grant blocks a cross-site stock transfer.
- Sector-wide grants cannot bypass site-specific WMS authorization.
- Existing warehouse, stock, procurement, portal and marketplace regression flow remains covered.

## External acceptance gates (not covered by SQLite tests)
- Disposable PostgreSQL 18 execution of migrations 094 and 095.
- RLS and FORCE RLS catalog assertions plus `opscore_runtime` privilege verification.
- Full HTTP tests for tenant substitution, forged identifiers, guessed IDs, cross-sector and cross-site read/write denial, and audit-chain verification.
- Route-to-data lineage coverage for all WMS and internal fulfillment paths.
- Independent WMS audience/network isolation certification.

Latest observed run set for code snapshot `42832144071ad519964ac60d8a3dbd84eb81ac5b`: OpsCore CI `49911718513`, PostgreSQL/S3-S5 acceptance `49911718563`, Docker acceptance `49911718376`, observability `49911718330`, closure gates `49911718215`, and DR acceptance `49911718391`. At observation, required jobs were queued/pending, not passed. These run IDs are historical once this manifest commit advances the PR head. Re-run and record exact workflow/job IDs and final conclusions against the final PR head before promoting #1104.

Do not treat this manifest or a queued workflow as evidence of a passing test.
