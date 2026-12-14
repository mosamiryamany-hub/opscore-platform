<!-- measured=2026-12-14 base_main=a12941a2b7d069f9de8f760b95451c0c6367e801 branches=251 -->
# Unique Features Catalog

This catalog separates **observed source deltas** from **accepted functional features**. A file added on a source branch is not automatically a complete or acceptable feature; each candidate still requires per-hunk behavioural comparison, tests, integration review, and security review before it can be marked accepted or merged.

## P0 source-delta inventory (compare against the recorded main SHA)

| Branch | Observed changed-file delta | Structural observation | Functional verdict |
|---|---:|---|---|
| `fix/i18n-100-no-legacy-pricing-2026-11-29` | 48 files (modified and removed; no added files) | Pricing, language manifests, contact-center i18n, release gates, and locale payloads changed. | PENDING_PER_HUNK_REVIEW |
| `feat/global-supply-warehouse-customer-marketplace-20261213` | 43 files; 117 commits ahead, 15 behind | Adds PostgreSQL migrations 090–092 **and** SQLite counterparts, an enterprise supply-chain service, HTTP/UI surfaces, and contract/live-isolation tests; modifies server, DB, route policy, OpenAPI and audit contracts. | UNIQUE_DELTA_FOUND; PENDING_BEHAVIOURAL_AND_MIGRATION_REVIEW |
| `feat/turnkey-buyer-delivery-20261127` | 22 files; 90 commits ahead, 602 behind | Adds branding configuration, encrypted backup code/tests and mobile server configuration; modifies server, DB adapter, bootstrap and tenant-context policy, plus buyer-delivery documentation. | UNIQUE_DELTA_FOUND; PENDING_BEHAVIOURAL_REVIEW |
| `feat/opscore-enterprise-complete-20261212` | 27 files; 65 commits ahead, 43 behind | Adds financial portfolio reporting and new command-room / decision-simulation surfaces; modifies AI contact center, geofencing, server, digital twin and control-room contracts. | UNIQUE_DELTA_FOUND; PENDING_BEHAVIOURAL_REVIEW |

## Correction to the initial structural classification

The earlier draft incorrectly marked several branch-added files as already present on `main`. The live three-way comparisons show these are **added on the source branches**, not present on the recorded `main`:
- Global Supply: `backend/sql/postgres/090_supply_chain_customer_marketplace.sql`, `091_supply_chain_ledger_reservations_serials.sql`, `092_supply_chain_force_rls_all.sql`, their three SQLite counterparts, and `backend/src/enterprise-supply-chain.js`.
- Turnkey Buyer Delivery: `backend/src/branding-config.js`, `backend/branding.config.json`, and `mobile/src/server-config.js`.
- Enterprise Complete: `backend/src/financial-portfolio-report.js`, the new executive command-room and decision-simulation pages, and the workflow command-room pages.

These structural deltas are **not** yet accepted features. They must be compared hunk-by-hunk with current main behaviour, and validated for API contracts, migrations, SQLite/PostgreSQL parity, RLS, permissions, Web/Android/iOS impact, and integration tests. No duplicate or superiority judgement is issued here.

## Current acceptance state

- Functional features accepted from these four P0 branches: **0**.
- Functional features merged from these four P0 branches in this harvest batch: **0**.
- All four P0 branches remain in the review queue; no source branch was deleted or merged by this inventory correction.
