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


---

## V6 final execution evidence — 2026-12-15

This section supersedes earlier execution statements in this document wherever a prior status conflicts with the verified merge and workflow results below. Historical branch comparisons and decisions above remain preserved.

### Mainline merges verified

| PR | Result | Merge SHA | Verified result |
|---|---|---|---|
| #1032 | MERGED | `b79f16a1202dbdb693326b81eaa695bda72d33bb` | Mobile login overflow correction |
| #1063 | MERGED | `dc9cad4dd9567ed60921807fc442187d39e2a093` | SBOM provenance and third-party license inventory rebind |
| #1062 | MERGED | `8accee1d6c83483dde3df88998918307aa3da8c5` | Purchase-order creation atomicity and rollback regression |
| #1064 | MERGED | `94f75123125b13ee18572e09c8cc47545c144756` | SQLite/PostgreSQL tenant-parent integrity, forward migration 093, PostgreSQL enforcement and gates |
| #1065 | MERGED | `df632218078735163cfb0d9985b90f7864962b18` | Expo Network weak module reference synchronization |

**Current main at this addendum:** `df632218078735163cfb0d9985b90f7864962b18`.

### PR #1065 exact-head acceptance

The PR head was `8f97fe54f477752d547670487b8388d08b1ef5bb`, with zero commits behind current main before merge. Its final changed-file set was limited to:

- `mobile/scripts/patch-expo-modules-jsi.js`
- `mobile/scripts/patch-expo-network.test.js`

The required strict-mainline checks passed on that exact head: `verify`, `vercel-contract-verify`, and `isolated-postgres-rls-and-http-acceptance`. Additional exact-head results passed: CodeQL, Vercel source verification, PostgreSQL 18/PostGIS/RLS/HTTP acceptance, Section 7, Closure Security and Observability, Team 3 reproducibility, Android Preview, Android Candidate Validation, iOS unsigned archive, and keyless Cosign PR signature acceptance. Cosign passed after one retry following a transient HTTP 403 while retrieving its pinned binary.

Artifacts retained from the exact PR head (GitHub artifact ZIP SHA-256 values, not claims about the inner APK/archive binary hashes):

| Platform evidence | Artifact ID | ZIP SHA-256 | Size |
|---|---:|---|---:|
| Android Preview APK | 16857668702 | `7f45bef55ed20d44f3daaf57e0ac0438d994a920f1d6411feb9a544bfe612248` | 66,287,744 bytes |
| Android CI candidate validation | 16859280052 | `36c0852ea12987c002a6e9e8d18033f968a3682c728598b1e6c5cf3d6c2b72f6` | 165,209,801 bytes |
| iOS unsigned device archive evidence | 16857304538 | `39a4e1a88960dfc1bf62cd83b5e53a6558e185706eef466bb76723f87098ad02` | 30,955,236 bytes |

These are CI-generated artifacts. They do not establish a signed Android store release, signed iOS distribution archive, installation on physical devices, or real-device login/permission/network acceptance.

### Post-merge main validation

Post-merge workflows were triggered against `df632218078735163cfb0d9985b90f7864962b18`. At the time of this addendum:

- SUCCESS: main `verify`; self-hosted compose fresh-database acceptance; CodeQL; Closure Security and Observability; Push on main; Vercel source verification.
- IN PROGRESS: post-merge Android candidate validation, iOS unsigned archive, and the PostgreSQL 18/PostGIS HTTP/browser acceptance jobs.
- SKIPPED: Android `commercial-release`; no commercial signing is claimed.
- The pre-merge exact-head Android Preview, Android Candidate Validation, iOS unsigned archive and PostgreSQL acceptance on #1065 all passed; post-merge main runs remain the authoritative final confirmation for main.

### Production provenance and database boundaries

- Latest observed Vercel Production deployment: `dpl_Fv2g6gnp8vaYFeSjSi4zvVSPLySa`, READY, source commit `c8ac94786b8b4d94bb814f976a42c14ba0d0146b`, source type CLI. This is behind current main `df632218078735163cfb0d9985b90f7864962b18`.
- Vercel team context returned no linked Git projects and no Origin connections. Production Git auto-deploy therefore remains **BLOCKED / OWNER_ACTION_REQUIRED** until the owner completes the appropriate GitHub App OAuth/Git Integration link. No project link, deployment, domain, environment variable, or secret was changed in this execution.
- Production migration-parity workflow run `49492368973` remained pending with zero jobs and targeted the prior main SHA `94f75123125b13ee18572e09c8cc47545c144756`; it is not production parity evidence for current main.
- Neon Preview migration/HTTP acceptance and Production Neon PITR historical restore probes were **SKIPPED** by the workflow's branch/environment gates. Read-only branch inventory and the presence of snapshot/PITR-named branches do not prove migration application or PITR restoration. These remain **NOT_CERTIFIED / OWNER_ACTION_REQUIRED**; no Neon migration or branch mutation was performed.

### Remaining release certification boundaries

- Android commercial signing and store submission: **NOT_CERTIFIED** (`commercial-release` skipped).
- iOS distribution signing: **NOT_CERTIFIED** (archive is unsigned).
- Physical-device installation/login, camera/location permission prompts and weak-device/weak-network acceptance: **DEVICE_REQUIRED**. Previously registered device-required items 118, 119 and 125–130 remain open until real device evidence is supplied.
- Buyer-environment evidence items 232, 233, 234 and 241 remain environment-dependent and are not closed by CI.
- The ten open Dependabot PRs #1050–#1059 remain separate dependency-maintenance work. They are not feature-harvest candidates; their bases are behind current main and multiple mobile/CodeQL PR checks failed. No bulk merge was attempted.
- PR #1039 remains unmerged; the documented per-file decisions stand. No blanket harvest was performed.
- The closure ledger was not modified.

### V6 disposition

**IMPLEMENTATION_HARVEST_MERGES_COMPLETE** for the verified V6 feature set listed above.

**FINAL_RELEASE_CLOSURE: BLOCKED / NOT_CERTIFIED** until current-main post-merge checks complete, Production Vercel Git provenance and source alignment are corrected by the owner, production migration parity and Neon Preview/PITR evidence are authorized and proven, and the applicable commercial-signing, physical-device and buyer-environment evidence is completed.

No `PROJECT_CLOSED` or `FINAL_RELEASE_SHA` is asserted by this addendum.


### Post-merge main validation completion — 2026-12-15

The follow-up mainline workflows have now completed on `df632218078735163cfb0d9985b90f7864962b18`:

| Workflow | Run | Result |
|---|---:|---|
| OpsCore CI | 49496780614 | **SUCCESS** — verify, self-hosted fresh DB and PostgreSQL 18/PostGIS HTTP acceptance |
| Vercel verification | 49496780774 | **SUCCESS** — source verification, contract verification and bound PostgreSQL HTTP acceptance; deploy job remained SKIPPED |
| iOS Native Archive Validation | 49496780627 | **SUCCESS** — unsigned archive evidence uploaded |
| Android Candidate Validation | 49496780550 | **SUCCESS** — release variants built using a one-run ephemeral test certificate; commercial-release remained SKIPPED |
| Closure Security and Observability | 49496780589 | **SUCCESS** |
| CodeQL | 49496780645 | **SUCCESS** |
| Push on main | 49496780037 | **SUCCESS** |

Post-merge main artifacts:

| Evidence | Artifact ID | ZIP SHA-256 | Size |
|---|---:|---|---:|
| iOS unsigned archive | 16858671336 | `c2f5103cd2313031130663d64dc2b6943cbbb9f3cd021514473c5363dc4fa0d9` | 30,955,274 bytes |
| Android CI candidate validation | 16859001632 | `d34e0ce3f6c2e95757dd64ac990d08462eedb991d1b2c81c84685d86bda48d41` | 165,209,784 bytes |

The artifact digests are for the GitHub Actions ZIP bundles, not the inner APK or archive binaries. These results certify CI candidate generation only: they do not replace signed commercial distribution, physical-device acceptance or buyer-environment proof. Production remains on the older CLI deployment SHA recorded above; the successful Vercel workflow did not deploy because its deploy job was skipped.
