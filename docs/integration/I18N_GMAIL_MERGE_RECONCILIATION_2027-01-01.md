# i18n Merge Reconciliation Audit — 2027-01-01

## Status

**OPEN — DO NOT MERGE THE THREE UI/MAP PRs AS-IS.**

This is an evidence-only audit commit on `audit/i18n-merge-reconciliation-20270101`, created from common base `fd9212690646e2cf85ef9c9d91b8d10324b3a43a`. No source branch, `main`, deployment, or database was modified.

## Exact refs inspected

- PR #1349 head: `0bad142be19cdf696672f5abdc32395874469f0a`
- PR #1343 head: `83648b4bc7a40838b38782d3fdb55d6faf5906b2`
- PR #1341 head: `f24f942f1835619b3e459bf73ad0ad288eaf3eb6`
- PR #1345 head: `ac7393ad5e8f86c265a4535b478ce712e469b7c6`
- PR #1346 head: `f0b52ac0b04d4b7f2aaed204a9c3d1b3cd07f515`
- PR #1353 head: `6151165610d949c98f970dcf59ec35cef6d215e6`

## Recomputed i18n inventory

| Branch | Source map entries | Unique IDs | Fallback IDs | sourceCommit |
|---|---:|---:|---:|---|
| #1349 | 1,377 | 1,376 | 181 | `cd3f2e25ded4a3ba79b06d3c593363683978fc6e` |
| #1343 | 1,260 | 1,259 | 0 | `680211279ab45cc4ac16d78d24fb1d246711354c` |
| #1341 | 1,199 | 1,198 | 3 | `cd3f2e25ded4a3ba79b06d3c593363683978fc6e` |

Across the three maps, the audit found **7 visible-ID collisions** (one ID assigned to different source strings) and **2 duplicate source strings assigned different IDs**. One collision is HTML entity spelling: `Recorded positions & GIS features` versus `Recorded positions &amp; GIS features`; normalize rendered text before deciding whether these are the same source.

### ID collisions requiring remap

| ID | #1349 | Other branch |
|---|---|---|
| visible.1196 | 12 hour | #1341: Place search |
| visible.1197 | 30 minute | #1341: Search places via the platform geocoder (MapTiler on the server). The API key never loads in the browser. |
| visible.1198 | 4 hours | #1341: Query |
| visible.1201 | API management partially available | #1343: One place for purchase history, delivery tracking, documents, support conversations, work orders and appointments. Shopping itself lives in the OpsCore Store. |
| visible.1202 | Accept | #1343: Prices and availability come from the same inventory the warehouse team works in. A submitted request becomes a real order you can follow in the customer portal. |
| visible.1301 | Origin longitude | #1343: This storefront renders in the browser. Without JavaScript the catalog stays available at /api/v1/commerce/store/catalog and your requests at /api/v1/commerce/store/orders. |
| visible.0829 | Recorded positions & GIS features | #1341: Recorded positions &amp; GIS features |

### Duplicate source strings with different IDs

- `Overview`: `visible.1302` versus `visible.fix0041`
- `Work orders`: `visible.1357` versus `visible.fix0044`

## Required reconciliation method

1. Build a canonical visible-string inventory from the **combined source tree**, not by selecting one branch's JSON map.
2. Normalize HTML entities and whitespace only according to the actual runtime extraction rules; preserve genuinely distinct strings.
3. Preserve existing IDs where the same normalized source string already has one unambiguous ID.
4. Allocate new, never-reused IDs for distinct strings that currently collide. Update all locale bundles, source-fallback registry, extracted manifest, coverage register, tests, and docs in the same atomic change.
5. Re-run the generator and strict validator from the final combined tree; assert one-to-one source-string/ID mapping and no ID reuse.
6. Re-run all affected i18n, RTL, Maps, Portal/Warehouse/Storefront browser and accessibility acceptance workflows on the exact final integration commit.
7. Obtain human translation review separately. Machine-draft bundles and passing locale-switch tests do not establish translation completeness.

Do not cherry-pick or overwrite the three JSON maps independently. Do not claim 181 fallback strings are fully translated.

## Gmail dependency ancestry

A fresh GitHub compare confirmed:

- #1345 → #1346: **diverged**, #1346 is 46 commits ahead and 5 behind #1345; merge base `c873697a3dae6411a55863e1f92104c750f1810b`.
- #1346 → #1353: #1353 is 15 commits ahead of #1346 and 0 behind; this edge is intact.
- Therefore the complete #1345 → #1346 → #1353 chain is **not** intact. Rebuild/reconcile #1346 against the current #1345 head, then rebuild #1353 on the corrected #1346. Do not merge #1344 independently; it is explicitly superseded by #1353.

No rebase, merge, or source rewrite was performed in this audit.

## Latest workflow evidence refreshed

- #1349 i18n browser run `53174690147`: completed success. Its job ran the 22 pages × 23 locales acceptance, uploaded report/screenshots.
- #1349 UI browser run `53174690106`: completed success. Its job includes both mocked authentication behavior tests and real-backend authentication integration tests, plus responsive, keyboard, RTL and axe acceptance.
- #1343 UI browser run `53174696375`: completed success.
- #1341 Vercel workflow `53165051325`: source verification, disposable PostgreSQL 18 acceptance, and keyless Cosign succeeded; production Neon PITR probe, Neon Preview migration, and `deploy` were skipped. This is **not** a production deployment or production PITR proof.

## Remaining blockers

- Canonical i18n map and bundle reconciliation.
- Human review of non-English translations.
- Real API-backed end-to-end workflows for Portal, Warehouse and Storefront (contract tests are not sufficient).
- MapTiler live-provider acceptance and privacy/retention review.
- Newsletter ancestry reconciliation and latest-head revalidation.
- Live Gmail OAuth/provider acceptance and inbox delivery remain unverified.

## Safety

This branch contains only this audit document. No application code was changed. No PR was merged. No production deployment or database operation was performed.


## Addendum — PR #1354 fallback correction and translation preservation

### Confirmed latest source data

- #1343 contains 62 new visible source strings not present in #1349. Every one is identical to the English source value in all 23 locale bundles (1,426 / 1,426 locale-string comparisons).
- Two additional duplicate source strings, `Overview` and `Work orders`, are also English source text in all 23 bundles under alternate IDs.
- Therefore 64 #1343 IDs must be treated as source fallbacks, not translations.
- #1341's three MapTiler additions are already registered as source fallbacks in that branch.

### Translation regression found and corrected in the stacked branch

Direct comparison of all 23 locale bundles found the #1343 branch's pre-correction values differed from #1349 on 1,051–1,180 of 1,195 keys in every non-English locale. The English bundle differed on one key. This would have discarded existing translations if #1343 were integrated as-is.

PR #1354 now restores all 23 #1349 locale bundles and updates their `sourceCommit` to the #1343 map's `680211279ab45cc4ac16d78d24fb1d246711354c`, preserving the runtime bundle/map source-commit equality check.

Latest PR #1354 head: `1d51c6be01168513193f888d7d907b8d3bfa8019`.

Verified on that head:
- 23 locale bundles, each with 1,195 keys.
- Every extracted-manifest key exists in every bundle; zero missing keys.
- None of the 64 fallback keys remains in a bundle.
- All 64 fallback IDs exist in the source map.
- Manifest: 31 pages, 1,195 unique strings, 1,196 source entries.

PR #1354: https://github.com/mosamiryamany-hub/opscore-platform/pull/1354

### Canonical cross-PR ID allocation plan

Keep #1349's existing IDs for its source strings. Normalize HTML entity spelling and whitespace before deduplicating. Allocate 65 new IDs for the 65 genuinely new strings from #1341 and #1343:

| New canonical IDs | Source |
|---|---|
| `visible.1377`–`visible.1379` | #1341 MapTiler strings currently colliding at 1196–1198 |
| `visible.1380`–`visible.1382` | #1343 Portal/Warehouse/Storefront strings currently colliding at 1201, 1202, 1301 |
| `visible.1383`–`visible.1441` | 59 #1343-only `fix000x` strings |

The duplicate source strings `Overview` and `Work orders` should resolve to #1349's existing IDs `visible.1302` and `visible.1357`. The `visible.0829` entity-spelling difference should remain one normalized source string and one ID.

Expected combined inventory after this allocation: 1,442 source-map entries, 1,441 unique IDs, and 246 source-fallback IDs (181 from #1349 plus 65 genuinely new fallback strings). The extracted manifest should remain 1,195 unique strings / 1,196 source entries, with the 31-page inventory from #1343.

Do not write the canonical map or stamp a new `sourceCommit` until the combined source tree is explicitly authorized and exists. All three original PRs remain unmerged; the source-commit identity for the combined tree is therefore not yet established.

### Latest CI state

At the time of this addendum, PR #1354 latest-head workflows are still running. Closure Security and Disaster Recovery have completed successfully; OpsCore CI verification, PostGIS acceptance, CodeQL, and both browser/accessibility workflows are not yet complete. No queued, skipped, or in-progress check is counted as PASS.


## Addendum — responsive acceptance failure isolated

Latest-head UI Browser & Accessibility Acceptance on PR #1354 reported one failure: `supply-chain.html` at a 390px mobile viewport. The report measured a 1,111px stock table and a 564px document width. The failing page and stylesheet are unchanged between PR #1343 and PR #1354; the defect is in the #1343 warehouse surface's mobile table layout, not the locale JSON edits.

A separate draft PR #1355 was created from the #1343 head to constrain the warehouse table at narrow viewports:
- Branch: `fix/warehouse-mobile-table-overflow-20270101`
- Commit: `bbf9d610cc18aa4be47653fa7f349b428f9c29c0`
- PR: https://github.com/mosamiryamany-hub/opscore-platform/pull/1355
- Change: mobile-only fixed table layout and wrapping for table headers/cells.
- Latest-head browser workflows are not yet complete; no PASS claim is made.

PR #1354 remains draft and unmerged. Its CodeQL, Closure Security, Disaster Recovery Operational Acceptance, and one UI Accessibility workflow completed successfully; OpsCore CI and PostGIS acceptance remain in progress, and the UI Browser & Accessibility workflow failed on the separate warehouse overflow described above. The second browser/accessibility workflow passed.


## Addendum — cross-PR visible-ID remapping applied

The coordinated allocation has now been applied independently on both affected PR branches:

- PR #1354 latest head `3ee4087f1aaa0a40dfee20a5fcdd24a4cd9b0ad8`: #1343's three numeric collisions remapped to `visible.1380`–`visible.1382`; 59 `fix00xx` IDs remapped to `visible.1383`–`visible.1441`; `Overview` and `Work orders` map to #1349's existing `visible.1302` and `visible.1357`.
- PR #1356 latest head `ebbe1b495b1dd139a8bf0c4ad45dee8a7c8a7525`: #1341's three MapTiler collisions remapped to `visible.1377`–`visible.1379`; fallback registry updated in lockstep.

Direct programmatic comparison of the latest #1349, #1343-fix and #1341-fix maps now reports:
- Shared ID with different normalized source text: **0** across all three pairs.
- Same normalized source text assigned different IDs: **0** across all three pairs.
- #1343 map: 1,260 entries / 1,259 unique IDs; 64 fallback IDs.
- #1341 map: 1,199 entries / 1,198 unique IDs; 3 fallback IDs.
- #1349 baseline: 1,377 entries / 1,376 unique IDs; 181 fallback IDs.

All fallback IDs in each branch exist in that branch's map and are absent from its extracted manifest. Expected union remains 246 fallback IDs, 1,442 map entries and 1,441 unique IDs. The map files remain on separate branches; no combined source tree has been created or stamped.

Latest checks at this update:
- PR #1356: both browser/accessibility workflows PASS; CodeQL, operational acceptance and closure security PASS; OpsCore CI and PostGIS still in progress.
- PR #1354: one browser/accessibility workflow PASS and one FAIL (the warehouse mobile/auth-bootstrap issue is tracked in #1355); OpsCore CI and PostGIS still in progress.
- PR #1355: latest head has browser/accessibility and full CI workflows running; no conclusion yet.


## Addendum — strict audit now understands source fallbacks

The first full CI run exposed a real contract gap: `generate-i18n-extracted-manifest.js` already excludes registered source fallbacks, but `i18n-coverage-audit.js --strict` still treated those same map entries as unknown keys and reported them missing from English catalog bundles. This made a correctly registered source fallback fail strict acceptance.

PR #1354 now includes a root-cause audit change at head `8bea4d1723ad8575207894a0f8d598d0ba10422b`:
- Strict audit loads and validates `visible-source-fallbacks.json`.
- Registered fallback IDs are excluded from the map-versus-manifest unknown-key check.
- Registered fallback IDs are excluded from the per-page English-catalog missing-key check.
- The strict audit verifies fallback IDs exist in the visible map, are absent from the extracted manifest, and are absent from every generated visible locale bundle.
- The coverage register reports the source-fallback count separately instead of silently counting these strings as translated.

This preserves the distinction between 1,195 manifest-tracked visible strings and 64 explicit source fallbacks. The 100 Contact Center locale catalogs are not altered or padded with English copies. CI for the new #1354 head is running; the strict test is not yet marked PASS.


## Addendum — combined PR #1354 acceptance candidate

PR #1354 now includes the i18n fallback correction, translation restoration, canonical ID remapping, strict-audit fallback semantics, and the warehouse mobile/RTL test fixes previously isolated in #1355.

- Latest combined head: `ea487ee25ddd8c329c1a209ec4bf13baede8d8f2`.
- #1355 is marked in its body as a superseded draft reference; do not merge it independently.
- #1356 remains the separate #1341 MapTiler ID remap branch. Its latest head has OpsCore CI verify PASS, both browser/accessibility workflows PASS, PostGIS acceptance PASS, operational acceptance PASS, and closure security PASS. Production PITR and Neon Preview probes are SKIPPED.
- #1354 latest-head workflows have started; browser/accessibility, strict CI, PostGIS, local runtime and operational acceptance are still in progress. No latest-head PASS is claimed yet.


## Addendum — legacy data-i18n aliases preserved

A subsequent strict-test run showed that the new canonical map IDs alone were insufficient: the Portal/Warehouse/Storefront HTML still contains 64 legacy `data-i18n` keys (`visible.fix00xx`, `visible.1201`, `visible.1202`, `visible.1301`). These are intentionally source-only labels and are not present in the 100-locale Contact Center English catalog.

PR #1354 latest head `421e52fa5b682a4d703ac4c2cece360af4fb1c73` now records an explicit 64-entry alias map from each legacy key to its canonical source-fallback ID. The strict audit:
- exempts both canonical fallback IDs and legacy aliases from English-catalog missing-key checks;
- verifies every alias points to a registered canonical fallback;
- verifies fallback IDs exist in the visible map and are absent from the extracted manifest and all locale bundles;
- reports canonical fallback and alias counts separately.

This keeps the 100 Contact Center catalogs unchanged and avoids treating English source text as translated content. The latest PR #1354 full CI and browser/accessibility workflows are running; strict acceptance remains pending.
