# Commerce Store (standalone section) — browser measurement, 2027-01-01

Page: `backend/web/commerce-store.html` + `commerce-store.css` + `commerce-store.js`
Branch: `feat/web-sections-portal-warehouse-store-20270101`

## Harness

Chromium 161 (Playwright headless shell), viewport 1440x900, `en-US`, page served from
`backend/web` on 127.0.0.1, `/api/v1/commerce/store/catalog` answered with 500 products,
`/api/v1/commerce/store/orders` with 12 orders (POST answered 201 `SF-0991`).
Two passes: 4x CPU + 150 ms RTT + 1.6 Mbps down / 675 kbps up, and unthrottled.

## Web Vitals

| pass | LCP | LCP element | CLS | TTFB | DCL | load | transfer bytes | resources | INP | max event |
|---|---|---|---|---|---|---|---|---|---|---|
| throttled (4x CPU, slow 4G) | 572 ms | P.cs-hero-lead | 0.0001 | 161 | 540 | 540 | 101,798 | 6 | 0 ms | 24 ms |
| unthrottled | 132 ms | P.cs-hero-lead | 0.0001 | 8 | 47 | 75 | 101,798 | 6 | 0 ms | 24 ms |

Thresholds: LCP <= 2500 PASS, CLS <= 0.1 PASS, INP <= 200 PASS.

## Functional assertions taken in the same run

- cards rendered after catalog resolves: 24 (page size) out of "500 products"
- search `Product 4`: 245.7 ms throttled / 180.1 ms unthrottled (includes the 140 ms debounce),
  result count "111 products"
- add to cart: `#csCartCount` = 1
- open drawer: 231.6 ms throttled / 213.4 ms unthrottled, `#csDrawer` visible
- submit: `#csCartMsg` = "Request SF-0991 accepted." and localStorage
  `opscore.commerce.store.cart.v3` = `[]` (cart cleared after acceptance)

## Baseline it replaces (same 500-product fixture, earlier storefront.html)

storefront.html measured CLS 0.1385 (needs improvement) with 300,015 transfer bytes.
commerce-store.html: CLS 0.0001, 101,798 transfer bytes, LCP 572 ms at 4x CPU vs 848 ms.

## Not claimed

Local static server only — no Vercel edge, no production API latency; headless Chromium only;
Lighthouse score not computed.
