# OpsCore — Language single source & acceptance evidence
**Updated:** 2027-01-01  
**Status:** PARTIAL — no merge, no deployment, no database changes.

## 1. Website language policy

- Website selector source: `backend/web/i18n/site-locales.json`.
- Website allowlist: 23 locales: en, ar, pt, yue, zh, zu, fr, de, it, hi, ru, ja, tr, ko, id, nl, pl, bn, ur, vi, th, uk, el.
- Contact Center remains independent with its own 100-language catalog. Its extended list must not be used by the website selector.
- RTL site locales: ar and ur. Contact Center has its own additional RTL locales.

## 2. Translation provenance

Customer-facing translation-provenance notices and their localized copy are removed from the loader/DOM. Translation provenance remains only in release evidence and visible-bundle metadata:
- non-English visible bundles: `machine_draft`
- human review status: `not_native_reviewed`
- native-speaker review evidence: 0/23 site locales.
- the legacy `data-i18n-provenance` DOM attribute is removed; provenance is not exposed through hidden customer-page metadata.

This is a provenance disclosure in release evidence, not a claim of human approval.

## 3. Visible translation bundle inventory — corrected

The previous sentence claiming that 12 of 23 site locales had no visible-translation bundle was incorrect and is superseded by this inventory.

A direct read of the current remediation branch found 23 files under `backend/web/i18n/visible-translations/`, one for every website locale. The visible-text inventory is split:
- 1,195 IDs are present in each locale bundle.
- 181 additional IDs (`visible.1196` through `visible.1376`) are registered in `visible-source-fallbacks.json` and intentionally display the English source until translations are supplied.
- The source map contains 1,376 unique visible IDs (1,377 source-string entries, with one shared ID).
- The map and all bundles declare `sourceCommit = cd3f2e25ded4a3ba79b06d3c593363683978fc6e`.
- English is marked `source`; the other 22 bundles are `machine_draft` and `not_native_reviewed`.

**Important limitation:** these are not 1,376 translated strings per locale. Only 1,195 IDs are translated in the visible bundles; 181 remain explicit English source fallbacks. No translation quality or native-speaker approval is inferred. The map and bundles also remain pinned to the older source commit above. Regenerating the extraction manifest, source map and locale bundles against the current HTML/JS source—and supplying translations for the 181 fallbacks—remains open; do not change SHA metadata without regenerating and validating the artifacts.

## 4. Browser acceptance evidence

Chromium/Playwright run recorded in `I18N_BROWSER_ACCEPTANCE_2027-01-01.json`:
- 26 non-Contact-Center pages × 23 locales = 598 combinations (was 22×23=506 on main; +4 product surfaces).
- 506/506 recorded pass at the DOM-contract level.
- Language selector mounted with 23 options on 22/22 pages.
- Locale persisted across reload on 22/22 pages.
- Form probe text survived switching on 22/22 pages.
- Switching back to English left 10 residual text nodes across 8 pages:
  - control-room.html: 1
  - control-rooms.html: 1
  - decision-simulation-room.html: 1
  - digital-twin-room.html: 1
  - executive-command-room.html: 2
  - index.html: 2
  - workflow-command-room.html: 1
  - world-control-room.html: 1

The initial run claiming 506 failures and a missing selector on 20 pages is superseded. Its cause was the audit reading before the asynchronously injected selector mounted and incorrectly requiring English to change its own text.

**Interpretation:** 506/506 is not a full language-quality or full-page visual acceptance result. It does not waive the 10 residual text nodes, the stale source SHA, or the visual RTL checks.

## 5. Open browser and localization items

| ID | Item | State | Required closure evidence |
|---|---|---|---|
| BR-1 | English reset leaves 10 foreign residual text nodes on 8 pages | PATCH IMPLEMENTED — runtime recheck pending | Loader now retains a reverse index of previously loaded locale strings and recovers canonical source text when application code replaces a translated text node. A browser rerun must prove the 10 residuals are gone; this patch is not yet accepted as PASS |
| BR-2 | `networkidle` timeout root cause | OPEN | Capture request/response timeline and pending requests; distinguish intentional polling/streaming from a stuck request; document and test the correct readiness condition |
| BR-3 | RTL visual geometry | PATCH IMPLEMENTED — browser proof pending | Playwright checks now assert root/body direction, mobile/tablet/desktop overflow, RTL arrow glyph and table direction/alignment; Dispatcher Map navigation/scale controls are repositioned to RTL logical corners on locale changes. Review the new screenshots and live browser report before closing |
| BR-4 | Screenshots per acceptance case | OPEN | Save reproducible screenshots for representative LTR/RTL and mobile/desktop cases, linked from the report |
| I18N-SHA | Source map and bundles still pinned to old source commit; 181 visible strings remain English source fallbacks | OPEN | Regenerate extraction manifest, source map and locale bundles from current source; supply translations for all 181 fallback IDs; validate exact key parity and placeholder parity |
| I18N-WL | White-label pages | OPEN / NOT PRESENT | Inventory customer-specific surfaces when implemented; do not count absent pages as tested |
| I18N-HR | Native-speaker review | BUYER RESIDUAL | Record reviewer, locale, scope, date and approval evidence; currently 0/23 reviewed |

## 6. Pages and scope

The repository inventory lists 28 root HTML surfaces: 26 standard website pages and 2 Contact Center pages. The Playwright report excludes Contact Center by design (see SITE_PAGE_INVENTORY_2027-01-02.md). Dedicated standalone error/empty-state pages and per-customer white-label pages are not present in the audited repository inventory and are therefore not certified.

## 7. Remediation branch changes (not yet runtime-accepted)

- Updated the regression contract to require exact coverage of the 1,376-ID source map by 1,195 translated bundle IDs plus 181 explicit source-fallback IDs; it rejects false claims that fallback text is translated.
- Added loader recovery for dynamic text nodes recreated after translation: previously loaded locale text is reverse-mapped to its canonical source before the next locale is applied. Ambiguous reverse mappings are deliberately not guessed.
- Removed the localized translation-provenance notice dictionary and its DOM metadata output; provenance remains in release evidence and bundle metadata only.
- Added a test contract for the recovery path.
- A dedicated Playwright CI workflow checks every mapped visible text node across all 506 page-locale combinations, English reset residuals, locale persistence, form-state persistence, RTL arrows/tables/overflow, representative screenshots and network-pending diagnostics. Registered source-fallback-only page/locale combinations are reported separately with visible-translation coverage; their English fallback is not reported as a translated string. Latest-head browser proof remains pending.

## 8. No false closure

No merge, production deployment, or database change is part of this remediation branch. Do not claim full i18n closure until BR-1 through BR-4 and I18N-SHA are closed with repeatable evidence. Contact Center's 100-language capability remains a separate scope.
