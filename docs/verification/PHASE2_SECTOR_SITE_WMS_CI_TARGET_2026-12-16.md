# Phase 2 CI target — 2026-12-16

Code target before this evidence manifest: `a8d80f6aa5195f6ac07e65ab7a6edb2bae1be63f`.

Branch: `security/persisted-sector-site-authorization-20261216`  
PR: #1104 (Draft)  
Base: `architecture/three-surface-separation-20261216`

## Focused tests required
- `node --test backend/test/sector-authorization-schema.test.js backend/test/sector-authorization.test.js backend/test/sector-authorization-postgres-migration.test.js backend/test/supply-chain-error-map.test.js`
- `node --test backend/test/supply-chain-http.test.js`
- Full repository OpsCore CI regression suite.

## Assertions represented by the tests
- Schema 35 creates persisted tenant/sector/site grants and explicit WMS binding columns.
- Grant lifecycle denies ungranted sites and applies revocation on the next authorization check.
- Legacy warehouse and item records remain unassigned until explicit, audited admin mapping.
- HTTP flow requires tenant sector/site setup and membership grants before WMS operations.
- API-key principals are denied by the WMS session gate and the denial is recorded.
- A tenant-enabled sector without a membership grant is denied.
- A client-supplied organization identifier cannot replace the authenticated tenant.
- A revoked site grant blocks a cross-site stock transfer.
- Existing warehouse, stock, procurement, portal and marketplace regression flow remains covered.

## External acceptance gates (not covered by SQLite tests)
- Disposable PostgreSQL 18 execution of migrations 094 and 095.
- RLS and FORCE RLS catalog assertions plus `opscore_runtime` privilege verification.
- Full HTTP tests for tenant substitution, forged identifiers, guessed IDs, cross-sector and cross-site read/write denial, and audit-chain verification.
- Route-to-data lineage coverage for all WMS and internal fulfillment paths.
- Independent WMS audience/network isolation certification.

Do not treat this manifest or a queued workflow as evidence of a passing test. Record exact workflow/job IDs and final conclusions before promoting PR #1104.
