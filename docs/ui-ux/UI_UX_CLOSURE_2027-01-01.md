# OpsCore UI/UX Closure — 2027-01-01

- Branch: `feat/ui-ux-audit-20270101` (not merged, not deployed).
- Code commits: `d8baed04937a8fdc2887c61b914f781a53aa5d1b` (legal `dir`, 3 aria-labels, base64/gradient noise) and `9989876a2c21d178a3eac08a63092a133bc58eb1` (duplicate H1 swap).
- Audit environment: Node 22.23.5, local server `http://127.0.0.1:4321`, SQLITE_PATH `/tmp/uiaudit/opscore.sqlite`, Playwright 1.66.1 (Chromium), axe-core injected with CSP bypass (page CSP is `script-src 'self'`).
- No backend, migration, GIS or mail-integration file was modified. No fabricated data was seeded to prove operational behaviour.

## 1. Duplicate H1

| Page | Before (git HEAD) | After (9989876) |
|---|---|---|
| order-fulfillment.html | 2 x `h1` in DOM ("Order fulfillment desk" login + "Marketplace fulfillment" panel) | 1 x `h1` ("Order fulfillment desk"); panel heading is `h2#fulfillAppTitle` |
| supply-chain.html | 2 x `h1` in DOM ("Warehouse operations" login + "Warehouse & inventory control" panel) | 1 x `h1` ("Warehouse operations"); panel heading is `h2#scAppTitle` |

Mechanism: `setHeading(id, tag)` in `order-fulfillment.js` / `supply-chain.js` swaps the tag when the visible panel changes (login visible -> login = h1, app = h2; app visible -> app = h1, login = h2), so exactly one `h1` exists at any time while panel titles stay headings. Attributes (`data-i18n`, `aria-label`, `id`) are copied to the replacement node. Headline size preserved by `.sc-hero h2` in `supply-chain.css` and `.fulfill-actions h2` in the page `<style>`.
Limit: the authenticated (app-visible) state was not exercised — no session, no seed data — so the swap branch that runs after sign-in is unverified in a browser.

## 2. supply-chain dir proof

`document.documentElement.dir = "ltr"`, `getComputedStyle(body).direction = "ltr"`, `lang = "en"` (markup declares `dir="auto"`; the i18n loader resolves it). After switching language to `ar`: `dir="rtl"`, computed direction `rtl`, H1 rendered as "عمليات المستودعات", horizontal overflow 0.

## 3. Language toggle (en -> ar -> en)

| Page | en | ar | back to en |
|---|---|---|---|
| index.html | dir ltr, "One surface for the whole operation." | dir rtl, "واجهة واحدة لإدارة عملية..." (2,286 Arabic chars), overflow 0, notice "ترجمة آلية — لم تُراجع بعد من متحدث أصلي." | dir ltr, English restored, overflow 0 |
| supply-chain.html | dir ltr, "Warehouse operations" | dir rtl, "عمليات المستودعات", overflow 0 | dir ltr, English restored |
| store.html | language `<select id="opscorePlatformLanguage">` present in tab order | selector race: `#opscorePlatformLanguage` not found within the probe timeout, so the Arabic switch was not measured | — |

## 4. Keyboard

- Tab order is logical: skip link -> header buttons/links -> language select -> form controls (`store.html`: skip, links, language select, `#catalogSearch`, `#catalogSector`, button, `#orderNotes`, link).
- Focus ring reported on every focused element (`outline`/`box-shadow` present).
- Shift+Tab returns to the previous control on all three pages.
- Enter on the first tab stop activates the skip link, path stays `/index.html`.
- Space on "Secure sign in" activates submit; focus then lands on the first input (native form validation).
- Escape: no `dialog[open]` and no `aria-expanded=true` node existed, so the Escape case is not applicable on these pages.

## 5. axe-core (9 pages)

| Page | Violations |
|---|---|
| index.html | 0 |
| control-room.html | `empty-table-header` (minor, 1 node) |
| control-rooms.html | `aria-allowed-role` (minor, 10 nodes) |
| contact-center.html | 0 |
| contact-center-room.html | `heading-order` (moderate, 1 node) |
| portal.html | 0 |
| store.html | 0 |
| order-fulfillment.html | 0 |
| supply-chain.html | 0 |

## 6. Contrast

502 text/background colour pairs were sampled from computed styles; 104 were flagged. The method does not composite translucent `rgba()` layers or gradient backgrounds, so flagged ratios such as 1.14 ("Home" link, `rgba(255,255,255,0.05)` over a gradient shell) and 1.08 (`.btn--primary`) are measurement artifacts, not proven WCAG failures. This item stays OPEN: it needs a composited-pixel measurement pass.

## 7. Search / sort / filter

- `store.html`: `#catalogSearch` and `#catalogSector` are visible and keyboard reachable, but 0 product cards render without an authenticated catalog call — the filter behaviour cannot be proved without real data, and no fake data was injected.
- `control-room.html`: `#searchRecords` / `#sortRecords` exist but the records table is auth-gated; not verifiable unauthenticated.

## 8. 401 handling

`GET /api/v1/me` -> `401 {"error":{"code":"UNAUTHENTICATED"}}`. `order-fulfillment.html` reacts by showing `#loginPanel` and hiding `#appPanel`, but `#loginMessage` stays empty: the only cue is the header text "Authentication required". Defect: no explicit in-panel sign-in notice on 401.

## 9. Official warehouse pages

No `warehouse.html` exists. Official surfaces: `supply-chain.html` / `supply-chain.js` (WMS: warehouses, inventory, suppliers, procurement, cycle counts), per `docs/architecture/UNIFIED_PRODUCT_CAPABILITY_INVENTORY.md` (CAP-SUPPLY-013) and `docs/architecture/MULTI_SECTOR_ENTERPRISE_PRODUCT_MODEL.md` §3.1; `order-fulfillment.html` is the employee fulfilment desk on the same WMS data, linked as "WMS" from its header.

## 10. Open items (not closed)

1. Contrast requires composited measurement.
2. axe findings: `empty-table-header` (control-room), `aria-allowed-role` x10 (control-rooms), `heading-order` (contact-center-room).
3. Authenticated states never rendered: the H1 swap branch, control-room table search/sort, and store catalog filtering are unproven.
4. `store.html` Arabic switch not measured (selector race after load).
5. `#loginMessage` empty on 401.
