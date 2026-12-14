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


## Live revalidation supplement — 2026-12-14

This supplement does not rewrite the historical harvest snapshot above. The original 251-branch inventory and its patch-id accounting were measured against historical `main` `a12941a2b7d069f9de8f760b95451c0c6367e801`; they are not a fresh 251-branch functional review against current `main`.

- Verified live `main`: `7a9300d9a62694da31d107444065bf4f776881b0`.
- PR #1037 is merged at that exact main SHA. Its 17-file restoration document and SHA-256 regression test are present on main.
- PR #1032 remains open at current head `53ff8d58ccb1d67e6289aad94432501a98f18f1a`. The iOS archive run is pending; Android candidate validation and main CI/security/Vercel gates are not all complete. No iOS archive or commercial Android release is certified by this supplement.
- PR #1035 remains open. Workflow 068 is present on main as a read-only verifier. The Team5 YAML parser change is not present on a remote branch/PR; do not treat the six existing Ruby-backed tests as proof of the requested Node-only folded-scalar/indentation regression fix.
- PR #1036 remains an inventory/documentation PR, not harvest completion. Its current-head CI and Vercel-bound acceptance must finish before merge.
- PRs #1038–#1041 remain Draft review vehicles. No feature from these four P0 branches is accepted or merged by this inventory batch.
- Historical inventory dispositions remain 41 patch-id-absorbed, 16 partially absorbed, and 194 functionally unexamined. Patch-id is not a functional-equivalence verdict.
- Archive reconciliation remains incomplete: 13 deleted branch names have no recovered original ref/SHA or zero-ahead proof; 248 archive rows still have `NOT_MEASURED_YET`; only the mobile archive-tag mismatch has a current-main comparison recorded (merge-base `7a9300d9...`, ahead 4, behind 0). The two other historical tag/head mismatches remain unmeasured. The three no-tag rows include `main` and two current harvest/evidence branches.

Current acceptance rule: no branch or feature may be labelled `MERGED_ON_MAIN` without checking the live main ref after merge and recording the resulting full SHA. P1/P2/P3 and all 16 partially absorbed branches remain in scope.
