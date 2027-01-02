# Site HTML page inventory — 2027-01-02

## Confirmed root website pages (Contact Center excluded)

Count: **26** (was 22 on `main`).

### Four pages added relative to `main`

| Page | Wiring | Role |
|------|--------|------|
| `commerce-store.html` | `i18n-loader.js` | Commerce storefront surface |
| `customer-portal.html` | `i18n-loader.js` | Customer portal |
| `storefront.html` | `i18n-loader.js` | Storefront |
| `warehouse-console.html` | `i18n-loader.js` | Warehouse console |

These are product surfaces present on branch `fix/i18n-strict-audit-provenance-20270102`; they are not hidden exclusions.

### Full list (26)

commerce-store, control-plane, control-room, control-rooms, customer-admin, customer-portal, customer-support, decision-simulation-room, digital-twin-room, dispatcher-map, executive-command-room, index, legal, offline, order-fulfillment, portal, privacy, refund, security, store, storefront, supply-chain, terms, warehouse-console, workflow-command-room, world-control-room.

### Excluded by design

- `contact-center.html`, `contact-center-room.html` — 100-locale Contact Center scope
- `verify/*.html` — diagnostic surfaces under subdirectory (not root inventory)

### Acceptance contract

- Playwright harness expects **26 × 23 = 598** page-locale combinations
- Every listed page must expose `#opscorePlatformLanguage` via `i18n-loader.js` and/or `platform-language.js`
- Source-level strict audit remains the coverage gate for catalogs; browser acceptance is the runtime gate

### Not claimed

- Human native review of machine_draft locales
- Production browser evidence on a live deployment of this SHA
