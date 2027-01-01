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
