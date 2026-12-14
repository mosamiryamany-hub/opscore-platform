# MASTER_FEATURE_INTEGRATION_BLUEPRINT

**Updated:** 2026-12-14 · Executive Assignment V4

## Authoritative baseline

- Reference branch: `main` only.
- Main SHA at this audit: `c8ac94786b8b4d94bb814f976a42c14ba0d0146b`.
- #1044 is merged at this main SHA.
- Vercel Production is READY and reports the same source SHA through deployment `dpl_Fv2g6gnp8vaYFeSjSi4zvVSPLySa`.
- Production deployment source is CLI. GitHub Auto Deploy is **NOT VERIFIED**.

Re-read the live `main` head before each subsequent phase and before every integration decision. This document is a dated audit snapshot, not a substitute for a fresh ref lookup.

## Mandatory integration sequence

1. **#1045 — provenance correction.** Correct all stale SHA/deployment statements, PR description, and PR matrix. Run required checks on the final PR head, obtain an independent documented review, and merge #1045 only after all conditions pass.
2. **#1032 — mobile CI recovery.** Rebase/update on latest `main` without dropping valuable changes. Resolve actual Swift 6.2 concurrency diagnostics in ExpoLocation without `@unchecked Sendable` or disabled checks. Make SBOM generation byte-reproducible without erasing meaningful provenance/content. Pass iOS unsigned archive, SBOM unit/release gate, `vercel-source-verify`, `vercel-contract-verify`, and all required gates on the final head. Do not merge early.
3. **#1039 — selective Supply Chain harvest.** Keep Draft; never merge the whole PR. Audit migration 091, every service hunk, tests, and the remaining changed files. Classify each delta and extract only proven unique/stronger/more-complete behavior into isolated changes based on latest `main`. No automatic copy of service or migration files.
4. **GitHub ↔ Vercel Auto Deploy.** Inspect the repository link and OAuth permissions. If authorization is available, prove a non-production Preview deployment from a controlled push/PR event and verify repo, branch and SHA metadata. Otherwise record AUTO_DEPLOY_BLOCKED with the exact owner/permission dependency. Do not change Production or environment variables.
5. **Commercial mobile and device acceptance.** Obtain owner-controlled signing evidence, commercially signed artifacts tied to the eventual source SHA, and physical-device installation/runtime evidence. Keep items 118, 119, 125–130 DEVICE_REQUIRED or OWNER_INPUT_REQUIRED until evidence exists.
6. **Final integration verification.** Re-read latest `main`; review every candidate PR; run backend, database, security, PostgreSQL 18, RLS, tenant-isolation, concurrency, migration/rollback and mobile gates. Re-run all required checks after the last merge and tie artifacts to the exact final main SHA.
7. **Single-SHA release certificate.** Only after every mandatory gate passes, bind GitHub main, build, SBOM SHA-256, source provenance, tests, database/security acceptance, Android/iOS signed artifacts, physical-device acceptance, Vercel Production SHA and release manifest to one verifiable source SHA.

## Non-negotiable controls

- `main` is the only comparison and integration reference.
- Never merge #1039 wholesale.
- No branch deletion or branch cleanup under this assignment.
- No Production, Vercel settings, or repository-secret changes without separate authorization.
- CLI deployment does not prove Git Auto Deploy.
- Android Preview and iOS unsigned archive are validation artifacts, not commercial releases.
- Do not close ledger items without evidence tied to the current `main` head.
- Do not declare PROJECT_CLOSED or FINAL_RELEASE_SHA while any mandatory gate remains open.
- Passing CI does not equal Production approval, mobile commercial/device acceptance, or Buyer Acceptance.

## Classification vocabulary

Use only evidence-accurate states: VERIFIED, PARTIAL, FAILED, BLOCKED, DEVICE_REQUIRED, OWNER_INPUT_REQUIRED. Feature deltas must additionally be classified as UNIQUE_FEATURE, STRONGER_THAN_MAIN, MORE_COMPLETE_THAN_MAIN, MAIN_STRONGER, ALREADY_IN_MAIN, NO_ADDITIONAL_VALUE, or UNVERIFIED.

Zero Illusion — no closure without evidence, no approval without real execution, and no final release without one proven SHA.

## V4 live execution update — 2026-12-14 22:00 UTC

### Verified progress

- The SBOM release gate now passes on PR #1032 head `3328b87b7ed1cdd9862450961984f46a71eb3e25`; the regenerated SBOM and committed bytes match, and the license inventory binds to the resulting SBOM blob `7f1a2aca838ae4467473ca93f31f09f8da889840`.
- The refreshed head's iOS unsigned archive has now FAILED with the same ten Swift 6.2 diagnostics: non-Sendable `self` captures in `LocationModule` and `LocationModuleNext`, non-Sendable `stop` capture in `PositionUpdatesSource`, and unsafe global mutable state in `PositionWatcher`. The existing Expo Network patch also contains two `@unchecked Sendable` helper classes and is not an acceptable concurrency fix. Android Preview remains in progress; Android Commercial Release candidate validation passed but its actual `commercial-release` job was SKIPPED.
- #1047 isolates purchase-order creation atomicity and has passed OpsCore CI, real PostgreSQL 18/PostGIS acceptance, Vercel source verification, Vercel contract verification, CodeQL, DR acceptance and Docker backup/restore. The self-hosted Compose job and Neon Preview/PITR sub-jobs were skipped. Independent review is still absent.
- #1048 was closed without merge after CI proved the proposed one-backslash change broke the exact 67-route proof matrix. Main's two-backslash JavaScript source literal is correct; no mainline change was made.
- #1039 has been SHA-audited across all 43 changed files against current main: 28 are already byte-identical to main and 15 contain actual differences. No whole-PR merge is authorized.

### Vercel Auto Deploy evidence

A read-only Vercel team-context lookup returned no linked Git projects. A repository-filtered project lookup returned zero results, although the named project exists and its latest Production deployment reports source `cli` with matching Git metadata. This does not establish GitHub-triggered Auto Deploy. Keep the state **NOT VERIFIED** and do not change Vercel settings or Production without separate authorization.

### Updated decision controls

- Keep #1032 open until its current-head iOS archive, SBOM, source/contract gates and all required checks pass.
- Keep #1045 open until independent review and final-head checks are recorded.
- Keep #1047 and #1048 Draft until their exact-head checks and independent reviews complete.
- Keep #1039 Draft. Do not transplant its PostgreSQL 091 trigger regression, weaker SQLite evidence, tenant-predicate removals, or stale 394-route acceptance baseline.
- Any SQLite tenant-composite constraint improvement in #1039 requires a forward migration for already-versioned databases; editing the historical 091 migration alone would not upgrade databases already at schema version 32.
- No final SHA, project closure, commercial mobile sign-off, physical-device acceptance or Buyer Acceptance is authorized by this update.


### PR #1039 — file-by-file delta classification

Baseline for this comparison: main `c8ac94786b8b4d94bb814f976a42c14ba0d0146b`; source branch head `ad267b66bb52c20d4ecd22adfbfff00e0868cc63`. All 43 listed paths were fetched from both refs and their Git blob SHAs compared.

**28 files were byte-identical to current main** (`ALREADY_IN_MAIN`):

- `backend/docs/API_INVENTORY.json`
- `backend/docs/RED_TEAM_TRANSACTION_AUDIT_RESULT.json`
- `backend/docs/openapi.json`
- `backend/scripts/api-inventory.js`
- `backend/scripts/postgres-signed-rls-purpose-acceptance.js`
- `backend/scripts/red-team-transaction-audit.js`
- `backend/sql/postgres/090_supply_chain_customer_marketplace.sql`
- `backend/sql/postgres/092_supply_chain_force_rls_all.sql`
- `backend/sql/sqlite/090_supply_chain_customer_marketplace.sql`
- `backend/sql/sqlite/092_supply_chain_force_rls_all.sql`
- `backend/src/db.js`
- `backend/src/schema-version.js`
- `backend/test/ai_contact_center.test.js`
- `backend/test/api_inventory_contract.test.js`
- `backend/test/migration-090-supply-chain-contract.test.js`
- `backend/test/migration-092-supply-chain-rls-parity.test.js`
- `backend/test/postgres-tenant-rls-live-isolation.test.js`
- `backend/test/sector_neutral_contract.test.js`
- `backend/test/supply-chain-http.test.js`
- `backend/web/index.html`
- `backend/web/portal-commerce.css`
- `backend/web/portal.html`
- `backend/web/portal.js`
- `backend/web/supply-chain.css`
- `backend/web/supply-chain.html`
- `backend/web/supply-chain.js`
- `docs/architecture/GLOBAL_SUPPLY_CHAIN_CUSTOMER_COMMERCE.md`
- `docs/commercial/THIRD_PARTY_LICENSE_INVENTORY_2026-11-24.json`

**15 paths had different blob SHAs** and were classified as follows:

| Path | Classification | Evidence-based disposition |
|---|---|---|
| `.github/workflows/opscore-customer-demo-neon-migrations.yml` | ALREADY_IN_MAIN | The changed target `br-still-firefly-bcf423rm` and endpoint host are already in current main. Read-only Neon verification confirmed the branch is ready, non-primary, non-default, unprotected, parented to `br-dark-base-bcq85nh7`, and has one active read-write endpoint at the pinned host. |
| `backend/docs/TRANSACTION_SCOPE_REVIEW.json` | UNVERIFIED | Four added findings rely on RLS for id-keyed updates, while the source service removes explicit tenant predicates; the review does not establish equivalent protection for SQLite. |
| `backend/docs/verification/SIGNED_TENANT_CONTEXT_ROUTE_MANIFEST.json` | MAIN_STRONGER | Branch manifest hash is stale relative to current main's route inventory/proof manifest. |
| `backend/scripts/signed-tenant-context-postgres-gate.js` | MAIN_STRONGER | The branch's one-backslash source literal evaluates incorrectly and fails exact 67-route matrix tests. Main's two-backslash source literal is correct. |
| `backend/sql/postgres/091_supply_chain_ledger_reservations_serials.sql` | MAIN_STRONGER | Branch narrows nested trigger allowance to DELETE only; main also permits nested UPDATE required by legitimate `ON DELETE SET NULL` referential actions while retaining direct mutation rejection. |
| `backend/sql/sqlite/091_supply_chain_ledger_reservations_serials.sql` | MORE_COMPLETE_THAN_MAIN | Branch adds composite tenant FKs and indexes for lots, reservations and ledger rows. However, editing historical migration 091 does not upgrade databases already at schema version 32; adoption requires a forward migration and data-preserving upgrade tests. |
| `backend/src/enterprise-supply-chain.js` | MAIN_STRONGER, with one extracted improvement | Branch removes explicit `organization_id` predicates from balance, transfer and receipt updates. Purchase-order atomicity was independently extracted into #1047 without importing those regressions. |
| `backend/src/production-api-route-acceptance-policy.js` | MAIN_STRONGER | Current main enforces 396 routes; branch falls back to 394. |
| `backend/src/server.js` | NO_ADDITIONAL_VALUE for reviewed Supply Chain routes | The Supply Chain HTTP surface is already present on current main; no additional safe route behavior was established from this branch delta. |
| `backend/test/demo-neon-write-gates.test.js` | ALREADY_IN_MAIN | The exact recovered Demo branch confirmation is already present in current main. |
| `backend/test/enterprise-supply-chain.test.js` | MORE_COMPLETE_THAN_MAIN | The fault-injection rollback test for atomic purchase-order creation was extracted into #1047. |
| `backend/test/migration-091-ledger-reservations-contract.test.js` | MORE_COMPLETE_THAN_MAIN, pending forward migration | Cross-tenant/orphan reference tests are valuable for the SQLite composite-FK improvement, but cannot be transplanted alone while main's schema-32 migration lacks those constraints. |
| `backend/test/next_value_2026.test.js` | MAIN_STRONGER | Branch changes operational-doctor schemaDbVersion expectation to 30 while the client contract and current schema are 32. |
| `backend/test/production-api-route-acceptance-policy.test.js` | MAIN_STRONGER | Branch expects 394 routes; current main correctly asserts 396. |
| `backend/test/red-team-route-contracts.test.js` | ALREADY_IN_MAIN | Current main already includes the six reviewed mutation contracts, including `supply_marketplace_mutations`. |

### Harvest outcome

- #1047 is the only code extraction created from this audit so far: atomic purchase-order creation plus a rollback regression test.
- The SQLite composite-FK improvement remains a documented candidate only; it needs a forward migration beyond schema version 32 before it is safe for existing installations.
- The Demo target refresh, red-team contract update, and all 28 byte-identical files are already represented in current main.
- No part of #1039 is authorized for bulk merge.


### Independent review gate

Current `.github/CODEOWNERS` assigns every path, including deployment-critical paths, only to `@mosamiryamany-hub`. GitHub review listings for #1045 and #1047 contain no reviews. Therefore an independent review cannot be manufactured by self-approval; both PRs remain unmerged pending a genuinely independent reviewer/owner assignment.

### Latest Mobile result on #1032 head `3328b87b7ed1cdd9862450961984f46a71eb3e25`

- SBOM release gate: SUCCESS.
- Vercel source verification: SUCCESS.
- Vercel contract verification and PostgreSQL acceptance: SUCCESS on this recorded head.
- iOS unsigned archive: FAILED with the ten exact Swift concurrency diagnostics listed above.
- Android Preview: IN_PROGRESS at the latest run snapshot.
- Android commercial candidate validation: SUCCESS, but the actual `commercial-release` job was SKIPPED.
- Section 7, CodeQL, Team 3 source acceptance and security/observability gates: SUCCESS.

The Android result is not a signed commercial artifact, and the iOS archive failure blocks Mobile acceptance. Keep #1032 open.
