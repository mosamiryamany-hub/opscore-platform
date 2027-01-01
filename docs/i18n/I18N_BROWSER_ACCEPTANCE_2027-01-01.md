# OpsCore — i18n real-browser acceptance (2027-01-01, directive §5.D)

Chromium via Playwright (headless), service workers blocked, non-local requests aborted, `/api/*` answered 200 JSON,
static server on 127.0.0.1:8099, viewport 1280x900, branch `opscore/i18n-single-source-20270101`.

## Measured (run 2 — after fixing the audit's own wait bug)

| metric | value |
|---|---|
| site pages audited (contact-center excluded) | 22 |
| locales per page | 23 |
| page-locale combinations | 506 |
| PASS | 506 |
| FAIL | 0 |
| failing checks | none |
| pages where the visible `<select id="opscorePlatformLanguage">` mounted with 23 options | 22/22 |
| pages that persisted locale across reload (last locale set = el) | 22/22 |
| pages where a typed form input survived the locale switches | 22/22 |
| pages with residual tokens after switching back to English | 8 -> [('control-room.html', 1), ('control-rooms.html', 1), ('decision-simulation-room.html', 1), ('digital-twin-room.html', 1), ('executive-command-room.html', 2), ('index.html', 2), ('workflow-command-room.html', 1), ('world-control-room.html', 1)] |

## Correction to run 1 (must not be reused)

Run 1 reported "switcher missing on 20/22 pages" and 506 failures. **Both were audit defects, not product defects:**
1. the selector is injected asynchronously by `platform-language.js`; run 1 read the DOM before it mounted. With a
   proper `wait_for_function` the selector is present with 23 options on all 22 pages;
2. the `en` row was asserted to change text, which is impossible by definition.

Run 1 artifacts (`I18N_BROWSER_ACCEPTANCE_2027-01-01.*` first version) are superseded by this file.

## Still open (observed, not waived)

| id | item | evidence |
|---|---|---|
| BR-1 | back-to-English leaves foreign tokens on 8 pages | residual token counts [('control-room.html', 1), ('control-rooms.html', 1), ('decision-simulation-room.html', 1), ('digital-twin-room.html', 1), ('executive-command-room.html', 2), ('index.html', 2), ('workflow-command-room.html', 1), ('world-control-room.html', 1)]; locale/direction return to en/ltr |
| BR-2 | `networkidle` hang | bypassed with domcontentloaded+waitForFunction, never root-caused |
| BR-3 | RTL layout geometry (alignment, arrow direction, table mirroring, map controls, small screens) | remediation added: browser assertions for RTL arrow glyph/table direction/alignment and viewport overflow; MapLibre navigation/scale controls now mirror to RTL logical corners. Awaiting a successful latest-head browser report and screenshots |
| BR-4 | screenshots per acceptance case | not captured in this pass |
| BR-5 | Visible translation bundle presence | CLOSED — inventory correction only | Repository-tree and bundle metadata inspection confirmed 23/23 site bundles, each with 1,195 keys. This does not resolve the separate stale sourceCommit issue (I18N-SHA).

## Remediation harness added (runtime result pending)

A dedicated Playwright workflow and `backend/scripts/i18n-browser-acceptance.js` were added to exercise all 22 root website pages across the 23 approved website locales (506 combinations), compare every mapped visible text node against the active locale bundle, test English reset residuals across mapped and translated values, preserve a form probe across locale changes, verify RTL direction, arrow glyphs, table direction/alignment, horizontal overflow at mobile/tablet/desktop viewports, capture representative screenshots, and record pending network requests when `networkidle` times out. Dispatcher Map has a separate real-browser assertion for its mirrored navigation/scale controls. This is a new acceptance harness, not a test result. Its CI run must complete successfully before any of these checks are marked closed.

Verdict: §5.D browser behaviour **previously passed only at the DOM-contract level (506/506)**; closure is **NOT** granted — BR-1..BR-4 and I18N-SHA remain open until the new browser report is produced and reviewed. BR-5's earlier missing-bundle claim was false and is superseded by the 23/23 inventory.
