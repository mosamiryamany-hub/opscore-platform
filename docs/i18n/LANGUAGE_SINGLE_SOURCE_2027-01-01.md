# OpsCore — Language single source & translation evidence (2027-01-01)

**Verdict: PARTIAL — do not treat as closure.** This document records what was
changed on branch `opscore/i18n-single-source-20270101` (base `main` = `52ffbc09`)
and, with equal weight, what is still **UNVERIFIED**.

## 1. Single source of truth

- `backend/web/i18n/site-locales.json` — the only declared list for the website language switcher.
  - 23 locales, `nativeName`, `dir` (rtl/ltr), `webSelectable`.
  - RTL locales in the site list: **ar, ur**.
- `backend/web/platform-language.js` now fetches `/i18n/site-locales.json` (falls back to
  the contact-center manifest only if that file is missing) and builds the option list from it,
  intersected with the runtime allowlist.
- `backend/web/i18n/i18n-loader.js` still holds `SITE_SUPPORTED` (23) and `SUPPORTED` (100);
  parity between the JSON and the loader array is enforced by
  `backend/test/i18n-single-source-2027.test.js` (drift fails the test).
- **Residual:** the list is duplicated in two places (JSON + loader array) with a parity test,
  not truly derived at runtime by the loader (it must stay synchronous). This is a known,
  tested duplication — not a hidden one.

## 2. Contact Center separation

- Contact Center keeps its own extended catalogue: **100 locales** (`locales/manifest.json`, `localeCount: 100`).
- The site list is a strict subset; no contact-center locale leaks into it (`test: contact center keeps its own extended list`).
- The contact-center selector is independent and does not change the platform language.

## 3. Translation provenance (kept, not shown)

- The visible "machine translation" badge was **removed from customer-facing UI**:
  the notice element is now emptied, hidden, and its text is stored as
  `data-i18n-provenance` metadata.
- Provenance is **retained** here and in `locales/manifest.json`:
  `translationProvenance = machine_assisted_draft`, `nativeReviewStatus = not_native_reviewed`.
- Human linguistic review: **0 of 23 site locales** have a documented native-speaker review.
  These translations were produced automatically and are **not** approved by a human reviewer.

## 4. Page inventory (24 HTML surfaces)

| page | i18n wired | language list | data-i18n attrs |
|---|---|---|---|
| `contact-center-room.html` | yes | contact-center-extended | 0 |
| `contact-center.html` | yes | contact-center-extended | 70 |
| `control-plane.html` | yes | site-23 | 0 |
| `control-room.html` | yes | site-23 | 0 |
| `control-rooms.html` | yes | site-23 | 0 |
| `customer-admin.html` | yes | site-23 | 0 |
| `customer-support.html` | yes | site-23 | 0 |
| `decision-simulation-room.html` | yes | site-23 | 10 |
| `digital-twin-room.html` | yes | site-23 | 0 |
| `dispatcher-map.html` | yes | site-23 | 0 |
| `executive-command-room.html` | yes | site-23 | 0 |
| `index.html` | yes | site-23 | 0 |
| `legal.html` | yes | site-23 | 0 |
| `offline.html` | yes | site-23 | 0 |
| `order-fulfillment.html` | yes | site-23 | 58 |
| `portal.html` | yes | site-23 | 77 |
| `privacy.html` | yes | site-23 | 0 |
| `refund.html` | yes | site-23 | 0 |
| `security.html` | yes | site-23 | 0 |
| `store.html` | yes | site-23 | 32 |
| `supply-chain.html` | yes | site-23 | 215 |
| `terms.html` | yes | site-23 | 0 |
| `workflow-command-room.html` | yes | site-23 | 13 |
| `world-control-room.html` | yes | site-23 | 0 |

Pages **not present** in the repo and therefore not covered: a dedicated standalone
error page, an empty-state page, and per-customer white-label pages
(see "Unresolved" below). A link existing is not evidence of coverage.

## 5. Key coverage

- Visible string map: **1196** entries, **1195** distinct keys, pinned to `sourceCommit cd3f2e25ded4a3ba79b06d3c593363683978fc6e`.
- Visible translation bundles present for: ar (1195), bn (1195), de (1195), el (1195), en (1195), fr (1195), hi (1195), id (1195), it (1195), ja (1195), ko (1195), nl (1195), pl (1195), pt (1195), ru (1195), th (1195), tr (1195), uk (1195), ur (1195), vi (1195), yue (1195), zh (1195), zu (1195).
- 12 of the 23 site locales have **no** visible-translation bundle at all — for those the page
  falls back to English text. Recorded as an open gap, not as a pass.

## 6. What was actually executed on this branch

| check | result |
|---|---|
| `node --test backend/test/i18n-single-source-2027.test.js` | see branch log (5 assertions) |
| existing i18n suites (contact_center_i18n, …_completion, i18n-strict-coverage, platform-language-contract, surface-i18n-parity) | re-run, see branch log |
| Playwright real browser (23 pages x 23 locales, console/network, RTL screenshots) | **NOT RUN — UNVERIFIED** |
| RTL/LTR layout test on real viewport | **NOT RUN — UNVERIFIED** |
| 22 other closure items in the directive (store, GIS, PITR, mobile, integrations, observability, white label, …) | **NOT STARTED — UNRESOLVED** |

Base: `main` = `52ffbc0951dd6c2bb1ad3853c889a6d70d113545` at time of writing. No push to `main`, no production deploy, no DB change.

## 7. Unresolved (named, with reason)

| id | item | reason | owner |
|---|---|---|---|
| I18N-1 | Real-browser switch test per page/locale | Playwright browser + running API session not available in this sandbox | engineering |
| I18N-2 | 12 site locales lack visible-translation bundles | no translated bundle exists; fallback to English is currently silent | content/engineering |
| I18N-3 | RTL visual review (alignment, arrows, tables, maps, small screens) | requires browser render | QA |
| I18N-4 | White-label per-customer pages | no such pages exist in the repo | product |
| I18N-5 | `networkidle` timeout root cause | not reproduced in this session | engineering |
| I18N-6 | Native-speaker review of translations | 0/23 reviewed; machine drafts only | buyer |
