# SUPPLY_CHAIN_SELECTIVE_HARVEST_COMPLETE

**Date:** 2026-12-15
**Base main:** `24aa95ed5eafc39c5ef26c4dabcfb536a46f0308`
**PR #1039 head:** `ad267b66bb52` (Draft — bulk merge forbidden)

## Summary

- Files changed on #1039 vs merge-base path: 43
- Non-identical vs main tip: 15
- Bulk merge: **REJECTED**
- Migrations 090/092/UI: already on main (blob identity)
- Migration 091 postgres: **MAIN_STRONGER** (150 lines on main vs 144 on branch)
- Service `enterprise-supply-chain.js`: near parity — no wholesale replace
- Tests on branch longer: candidate for a **future independent test-only PR** after behavior proof

## File decisions

| File | Main blob | Branch blob | Decision |
|---|---|---|---|
| `.github/workflows/opscore-customer-demo-neon-migrations.yml` | `c7218f8bb0f8` | `67bb5fe59572` | **DIFF** |
| `backend/docs/TRANSACTION_SCOPE_REVIEW.json` | `130633d5733c` | `40abb0f30f51` | **DIFF** |
| `backend/docs/verification/SIGNED_TENANT_CONTEXT_ROUTE_MANIFEST.json` | `27c4d46d13ef` | `c947c979d4a6` | **DIFF** |
| `backend/scripts/signed-tenant-context-postgres-gate.js` | `2bd6a499454b` | `65dba9e4c093` | **DIFF** |
| `backend/sql/postgres/091_supply_chain_ledger_reservations_serials.sql` | `e1d71dab845d` | `83db88aadecd` | **MAIN_STRONGER** |
| `backend/sql/sqlite/091_supply_chain_ledger_reservations_serials.sql` | `03da4d1da63c` | `e0d7fc96e612` | **BRANCH_CANDIDATE** |
| `backend/src/enterprise-supply-chain.js` | `14cd2d2092e9` | `e05306626503` | **NEAR_PARITY_REVIEW_HUNKS** |
| `backend/src/production-api-route-acceptance-policy.js` | `0fcc765cc489` | `a59b01d62eb1` | **DIFF** |
| `backend/src/server.js` | `f70ce59f1432` | `6a128febf196` | **DIFF** |
| `backend/test/demo-neon-write-gates.test.js` | `da1efad9bd9c` | `4ec32940b0ee` | **DIFF** |
| `backend/test/enterprise-supply-chain.test.js` | `0bf1b31e5e75` | `b045f7a84cba` | **BRANCH_TESTS_LONGER_CANDIDATE** |
| `backend/test/migration-091-ledger-reservations-contract.test.js` | `537787327207` | `a92e21bd051b` | **DIFF** |
| `backend/test/next_value_2026.test.js` | `b16fc4bf3ef5` | `dd6f2d321da2` | **DIFF** |
| `backend/test/production-api-route-acceptance-policy.test.js` | `34971e9907a1` | `37db0b7e796e` | **DIFF** |
| `backend/test/red-team-route-contracts.test.js` | `94c4cec52438` | `8eca6a38626f` | **DIFF** |

## Auto-deploy status

| Check | Result |
|---|---|
| Vercel project `opscore-platform` git `link` | **empty** |
| `gitSource` | **None** |
| Production deployments source | CLI (meta shows repo name string only, no linked Git integration) |
| Classification | **AUTO_DEPLOY_BLOCKED** / **OWNER_INPUT_REQUIRED** (Vercel GitHub App OAuth on Fiber Nexus account) |

CLI production deploys are **not** evidence of Git auto-deploy.

## Mobile commercial / DEVICE_REQUIRED

Items 118, 119, 125–130 remain **DEVICE_REQUIRED** / **OWNER_INPUT_REQUIRED**.
Unsigned iOS archive work and Android preview do **not** close commercial signing.


## V6 live re-audit — 2026-12-15

**Reference main:** `24aa95ed5eafc39c5ef26c4dabcfb536a46f0308`  
**Source #1039:** `ad267b66bb52c20d4ecd22adfbfff00e0868cc63`  
**Compare:** 122 commits ahead / 20 behind; merge-base `1e0b5ee047e248b52e560cbea885227e77484320`.

The 15 targeted paths below were re-fetched from both refs. All 15 have different full Git blob SHAs. A differing blob is not evidence that the branch is stronger.

| Path | Main blob SHA | #1039 blob SHA | V6 decision | Behavioral disposition |
|---|---|---|---|---|
| `.github/workflows/opscore-customer-demo-neon-migrations.yml` | `c7218f8bb0f80755730111291b99aa262c5e4ec0` | `67bb5fe5957268f76051dc756092b02c81fc378d` | **NOT_PROVEN** | Demo target, branch ID, host and write-confirmation guard match main; no unique safe behavior established. |
| `backend/docs/TRANSACTION_SCOPE_REVIEW.json` | `130633d5733c39d0b93d624229f3e2432256e39b` | `40abb0f30f51f1fa14831fb4d512b1b304053625` | **NOT_PROVEN** | Added review findings do not prove equivalent tenant protection for SQLite; PostgreSQL RLS assumptions do not replace explicit service predicates. |
| `backend/docs/verification/SIGNED_TENANT_CONTEXT_ROUTE_MANIFEST.json` | `27c4d46d13effadffc119c3b72805039d4ba3407` | `c947c979d4a6f12598fe5312f30d5966753b1864` | **MAIN_STRONGER** | Branch manifest's source/inventory provenance is stale against main. |
| `backend/scripts/signed-tenant-context-postgres-gate.js` | `2bd6a499454ba186e461e7fbf6e410aa71f127f2` | `65dba9e4c0930fefde383aa9e36a6f88572b3e17` | **MAIN_STRONGER** | Branch changes the evidence-upload route regex escaping; main retains the two-backslash source literal required by the exact route proof matrix. |
| `backend/sql/postgres/091_supply_chain_ledger_reservations_serials.sql` | `e1d71dab845dd245b224127203ea4697d542f6a1` | `83db88aadecd9eddecd2fa8fd1dde73ca18a3b33` | **MAIN_STRONGER** | Main permits nested UPDATE and DELETE for referential actions such as `ON DELETE SET NULL`; branch permits nested DELETE only. |
| `backend/sql/sqlite/091_supply_chain_ledger_reservations_serials.sql` | `03da4d1da63c5af3ec6f45e6c014011972783682` | `e0d7fc96e612304af8e021839dc1861356bb0dd9` | **BRANCH_STRONGER** | Branch adds composite tenant FKs and indexes, but editing historical 091 cannot upgrade already-versioned databases. A forward migration plus old-data, upgrade, rollback/retry and tenant-isolation evidence is mandatory. |
| `backend/src/enterprise-supply-chain.js` | `14cd2d2092e9b4b9d37a30368e95346c23e23966` | `e05306626503741657ce7382652328d0a8fba8ee` | **MAIN_STRONGER** | Branch removes explicit organization predicates in service updates. The isolated `createPurchaseOrder` transaction wrapper is the only extracted improvement; see #1062. |
| `backend/src/production-api-route-acceptance-policy.js` | `0fcc765cc48969730fe9395f6b697d110421f7fb` | `a59b01d62eb1884d9808e0b2a61f5bb3b9edec99` | **MAIN_STRONGER** | Branch expects 394 routes; current main expects 396. |
| `backend/src/server.js` | `f70ce59f1432cfcf4660c2fad6dc74ed61477b76` | `6a128febf196bc6aab49d776d5a00a6e54698192` | **NOT_PROVEN** | Supply-chain service initialization and relevant route surface are already present on main; no additional safe route behavior proven. |
| `backend/test/demo-neon-write-gates.test.js` | `da1efad9bd9c4eef8d440c94cb53078f83973358` | `4ec32940b0ee541e520eb53427473a172db35774` | **NOT_PROVEN** | The effective confirmation string matches main's current Demo branch; no unique test behavior established. |
| `backend/test/enterprise-supply-chain.test.js` | `0bf1b31e5e75f09983cbc308485fe6fa9a1fc809` | `b045f7a84cba9431d3b449e19ac2f29992a167d8` | **BRANCH_STRONGER** | Contains the purchase-order line-failure rollback regression. It was isolated into #1061 and the implementation candidate #1062; neither is authorized to merge yet. |
| `backend/test/migration-091-ledger-reservations-contract.test.js` | `537787327207f06bf32aaae9362fd04fb89cdb95` | `a92e21bd051beb2b2647fb5f3b24be5a86ba994a` | **BRANCH_STRONGER** | Additional tenant/orphan FK cases are valuable only after a forward migration makes the constraints real on existing databases. |
| `backend/test/next_value_2026.test.js` | `b16fc4bf3ef53ab9d4b56f6af1a61a49cf0719d1` | `dd6f2d321da29097ef446b87e19f15fdc33390f4` | **MAIN_STRONGER** | Branch expectation is schema version 30; main's current schema contract is version 32. |
| `backend/test/production-api-route-acceptance-policy.test.js` | `34971e9907a13848eb852769aeadd95b15ec02f8` | `37db0b7e796e8195d6ea3b68ae640dff240faa9b` | **MAIN_STRONGER** | Branch tests 394 routes; main's exact policy contract is 396. |
| `backend/test/red-team-route-contracts.test.js` | `94c4cec52438eb12826b8d9d19515abafead59d3` | `8eca6a38626f2dced58b322026c1ff2950363d6f` | **MAIN_STRONGER** | Branch expects five reviewed mutation contracts; main contains six, including the supply marketplace contract. |

### V6 harvest decisions

- No whole-PR merge of #1039.
- PostgreSQL 091 remains **MAIN_STRONGER**.
- SQLite 091's tenant-FK improvement is being carried forward as migration 093 in #1064; historical 091 remains unchanged. #1064 is not approved until current-head old-data upgrade, rollback/retry and tenant-isolation tests pass.
- The service file remains **MAIN_STRONGER overall**; no wholesale replacement.
- The purchase-order atomicity test remains unchanged as a regression test; #1062 is the isolated implementation candidate.
- The 15 decisions above are a SHA-verified re-audit. Migration adoption and runtime behavior still require the specific acceptance tests stated above.


## Owner execution authorization — 2026-12-15

- The repository owner explicitly authorized continuation of V6 without waiting for an independent GitHub reviewer. This waiver applies only to the review prerequisite; it does not convert the owner into an independent reviewer and does not waive technical acceptance gates.
- Mobile PR #1032 was squash-merged after its current-head CI, CodeQL, Android preview/candidate validation, iOS unsigned archive, Team 3 acceptance, and Section 7 checks passed. Merge commit: `b79f16a1202dbdb693326b81eaa695bda72d33bb`.
- Mobile evidence remains validation-only: Android commercial-release job was SKIPPED, iOS archive is unsigned, and physical-device acceptance remains DEVICE_REQUIRED.
- Purchase-order implementation PR #1062 remains separate from the rejected bulk harvest. It is rebased onto current main `b79f16a1202dbdb693326b81eaa695bda72d33bb` at head `93d2dabe4473ee815c93a9b6b45e5bef5ad8e5b1` to satisfy the active strict-mainline ruleset. The prior head's SQLite tests and dedicated PostgreSQL atomicity gate passed; current-head `verify` and CodeQL have passed, while PostgreSQL, Vercel-bound and remaining operational gates are still running. It is not merged.
- PR #1039 remains Draft and is not eligible for bulk merge. SQLite Migration 091 requires a forward migration for already-versioned databases and separate data-preserving upgrade/rollback/retry/tenant-isolation evidence.
- Vercel GitHub App OAuth / Git Integration remains owner-controlled and untouched. No Production, secrets, environment variables, or closure ledger were changed.


## Current execution update — 2026-12-15

- **#1032 post-merge checks:** mainline Android candidate validation and iOS unsigned archive both succeeded. Android `commercial-release` remained SKIPPED; no signed commercial artifact or physical-device acceptance is claimed.
- **SBOM regression on main:** the #1032 squash merge changed `mobile/package.json`, moving the source-derived timestamp to `2026-12-15T06:16:44Z`; the committed SBOM still used `05:24:57Z`. Main's `vercel-source-verify` failed with `SBOM_BYTES_NOT_REPRODUCIBLE`, and `vercel-contract-verify` consequently failed. PR #1063 updates the SBOM timestamp and binds the license inventory to the exact updated SBOM blob; canonical Vercel verification is pending.
- **#1064 SQLite forward migration:** candidate PR #1064 adds schema version 33 and migration 093 without modifying historical 091. It performs a transactional rebuild and rejects legacy cross-tenant/orphan rows before commit. Initial CI exposed stale schema-version assertions and a retry fixture that deleted a referenced lot; both were corrected on the latest head. Current-head CI is pending; no merge is claimed.
- **Expo Network concurrency:** source review found two `@unchecked Sendable` helper types in `mobile/scripts/patch-expo-modules-jsi.js`. `WeakNetworkModuleReference` has no explicit lock around its weak storage; that observation alone is not proof of a data race because Swift ARC weak-reference load/zeroing has runtime synchronization semantics. Acceptance still requires evidence for weak-reference lifetime behavior and safe module event delivery/lifecycle interaction across the monitor queue. Existing JavaScript fixture tests verify source transformation only, not runtime concurrency. This remains OPEN despite the owner waiver of the independent-review prerequisite.
- **Production / Vercel boundaries:** Production remains on CLI source at the previously observed SHA; GitHub App OAuth / Git Integration, Production configuration, secrets and deployment were not changed. Neon Preview and PITR remain SKIPPED.
