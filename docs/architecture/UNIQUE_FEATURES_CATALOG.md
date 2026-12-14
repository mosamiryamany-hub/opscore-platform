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


## Second live revalidation — 2026-12-14 (after financial fix merge)

This supplement supersedes earlier live-status notes above where they describe a prior main head or earlier CI state. The historical inventory baseline remains measured against `a12941a2b7d069f9de8f760b95451c0c6367e801`; the first live revalidation used `7a9300d9a62694da31d107444065bf4f776881b0`. The current `main` ref is now `e96ccbdc5a998e11b72dfcf314c62322c00aca77`.

- **#1037 — MERGED_ON_MAIN.** Its evidence-restoration document and 17-path SHA-256 regression test remain on main.
- **#1042 — MERGED_ON_MAIN at `e96ccbdc5a998e11b72dfcf314c62322c00aca77`.** The financial portfolio truncation defect is fixed by fetching `limit + 1`, returning at most `limit`, and reporting truncation only when the extra row exists. The regression test proves both the exact-limit case and a third-row overflow case. The source and test files were fetched from main after the merge.
- **#1043 — REJECTED_WITH_REASON / closed without merge.** It duplicated #1042 with less complete overflow coverage; the accepted implementation is #1042.
- **#1032 — PR_OPEN / mobile archive validation pending.** Current head: `85136bf7b180e25f56977a373e1159de2bf77da7`. The previous iOS run cleared CocoaPods and failed in the Xcode build of `ExpoModulesJSI` with Swift 6.2 diagnostic `sending 'slot' risks causing data races`. This head adds a version- and source-shape-guarded `UncheckedSendable` postinstall patch for the locked `expo-modules-jsi@58.0.24`, plus idempotency and fail-closed tests. Its replacement iOS archive run is still pending at the time of this supplement; do not certify iOS archive completion until the new run finishes successfully. Android preview and commercial validation are still separate: candidate output is not a store-signed release, and the commercial signing job is currently skipped on this run.
- **#1035 — PR_OPEN.** Its hosted OpsCore CI run passed Team5 governance (10/10), Team5 live-evidence contract (4/4), and Team5 YAML permissions matrix (6/6), all with zero failures or skips. The earlier Ruby absence was a local-environment observation, not a current hosted-CI failure. The branch is one commit behind current main and still documents 13 reported deletions whose original head SHA, merge-base, and zero-ahead evidence are unavailable; those deletions remain uncertified.
- **#1036 — PR_OPEN / inventory documentation only.** Its latest recorded OpsCore CI, security, CodeQL and Vercel runs passed. The inventory is still not a completed feature harvest: it records historical branch measurements, not functional acceptance. Its live-current-main fields and mobile branch row are being refreshed to distinguish the archival snapshot from the current branch head.
- **#1038–#1041 — UNDER_REVIEW.** These remain Draft review vehicles. No feature from these four P0 source branches is accepted or merged by this inventory batch. Existing findings about i18n/pricing approval, Global Supply's SQLite/PostgreSQL integrity and concurrency, Buyer Delivery's restore/installer proof, and Enterprise browser/tenant behavior remain outstanding. The financial portfolio module was already present on main; its truncation defect is now corrected by #1042 and must not be counted as a newly harvested #1041 feature.
- The branch baseline remains historical: 41 branches mechanically patch-id-absorbed, 16 partially absorbed, and 194 functionally unexamined. Patch-id is not functional-equivalence evidence. P1/P2/P3 and the 16 partially absorbed branches remain in scope.
- Archive reconciliation remains incomplete. The 13 reported deleted branch refs still lack recoverable original refs/SHAs and per-branch zero-ahead proof. Blank merge-base/ahead/behind values remain unmeasured, not zero. The updated mobile source row records its live branch head separately from the older archive-tag target.

**Current acceptance rule:** only code actually present on the verified current main head can be recorded as `MERGED_ON_MAIN`. CI success on a PR, a preview build, an archive tag, or patch-id absorption does not by itself close a feature.


## Third live revalidation — 2026-12-14 (post-SBOM and SQLite ledger changes)

This section supersedes the earlier live measurements in the two supplements above where later branch commits have moved. Current main remains `e96ccbdc5a998e11b72dfcf314c62322c00aca77`.

- **#1032 mobile — PR_OPEN.** Current head `2d53079936c4daa3a7c1ac5db0a2d70527c1b24b`, merge-base `7a9300d9a62694da31d107444065bf4f776881b0`, 12 commits ahead / 1 behind current main. The SBOM refresh was committed and the new Vercel `vercel-source-verify` and Team 3 reproducible bundle checks passed. OpsCore CI verify, Security, Section 7 and CodeQL are passing/completing; real PostgreSQL 18 acceptance remains in progress. Android preview and candidate builds remain in progress. The Android commercial signing job is skipped, and the iOS archive workflow is pending with no job started at this checkpoint. Thus neither a signed commercial Android release nor a successful iOS archive is certified.
- **#1035 hygiene inventory — PR_OPEN.** Team5 hosted tests passed (governance 10/10, live evidence 4/4, YAML permissions matrix 6/6). A squash-merge attempt was rejected by GitHub branch protection because 3 required status checks were expected and not present. No bypass was attempted; PR remains unmerged. The 13 externally reported deletions remain uncertified because original ref/SHA and exact zero-ahead proofs are missing.
- **#1036 harvest documentation — PR_OPEN.** Updated docs and CSVs now record mobile head `2d530799...`, 12 ahead / 1 behind, and keep historical measurement baseline distinct from current main. Latest OpsCore CI and CodeQL passed; the Vercel run completed source verification but its PostgreSQL 18 acceptance job was still in progress at this checkpoint. This inventory is evidence and planning, not evidence that the 251 branches have been functionally reviewed.
- **#1039 Global Supply — UNDER_REVIEW.** Latest draft head `ee77813564133a19c2c29391d9b698556614e158` adds SQLite 091 composite organization-scoped foreign keys for lots, reservations and ledger, adds real cross-tenant/orphan rejection tests with SQLite FK enforcement enabled in both driver paths, and renames the single-connection reserve test so it no longer claims concurrency proof. No workflow runs/checks were visible on that new head at the checkpoint. A two-connection PostgreSQL reservation-race test and disposable PostgreSQL 090–092 migration/RLS acceptance remain required. No production migration was applied.
- **#1038, #1040 and #1041 remain UNDER_REVIEW / Draft.** Their previous review findings remain outstanding. #1041 financial portfolio truncation has been corrected by #1042 on main; it is not a newly harvested Enterprise feature.
- **#1042 — MERGED_ON_MAIN** at `e96ccbdc5a998e11b72dfcf314c62322c00aca77`; its code and exact-limit/overflow regression test were fetched from main after merge. **#1043 — REJECTED_WITH_REASON**, duplicate closed without merge.
- Historical branch counts and classification remain unchanged pending functional re-review: 41 patch-id-absorbed, 16 partially absorbed, 194 functionally unexamined. Archive rows with blank current measurements are unmeasured, not zero. The 13 reported deleted refs remain unrecovered and uncertified.

**Current project disposition:** not closed. No feature is counted as integrated unless its implementation and evidence are verified on current main. Preview candidate builds, passing PR tests, archive tags and patch-id matches are not release or functional closure evidence.
