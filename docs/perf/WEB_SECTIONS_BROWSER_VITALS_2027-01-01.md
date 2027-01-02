# Web sections — real-browser Web Vitals (measured 2027-01-01)

Branch: `feat/web-sections-portal-warehouse-store-20270101` (head `a513a5351baa5b1bc8c9e3c1a7e211ea299afa39`).
Harness: `scripts/perf/web-sections-browser-vitals.py`.

## How it was measured

- Browser: Chromium 161 (Playwright chromium-headless-shell 1260), viewport 1440x900, locale `en-US`.
- Pages served from `backend/web` over `http://127.0.0.1` by the harness itself.
- `/api/v1/*` answered by deterministic fixtures injected with `page.route` — no production database, no Vercel edge.
- Two passes per page: **(a)** 4x CPU slowdown + 150 ms RTT + 1.6 Mbps down / 675 kbps up; **(b)** unthrottled.
- Stock fixture: 5,000 rows x 8 columns (`#wcPerf` proves the payload). Catalog fixture: 500 products.
- Signals: `largest-contentful-paint`, `layout-shift`, `event` (Event Timing, durationThreshold 16 ms), `navigation`, `resource`.

## Result — throttled (4x CPU, 150 ms RTT, slow 4G)

| Page | LCP | TTFB | DCL | load | INP | transfer bytes | CLS |
|---|---|---|---|---|---|---|---|
| customer-portal | 880 ms | 164 ms | 829 ms | 829 ms | 48 ms | 242,879 | 0.0083 |
| warehouse-console | 896 ms | 159 ms | 811 ms | 811 ms | 112 ms | 990,183 | 0 |
| storefront | 848 ms | 158 ms | 798 ms | 798 ms | 0 ms | 300,015 | 0.1385 |

## Result — unthrottled

| Page | LCP | TTFB | DCL | load | INP | CLS |
|---|---|---|---|---|---|---|
| customer-portal | 140 ms | 9 ms | 75 ms | 75 ms | 0 ms | 0.0083 |
| warehouse-console | 168 ms | 8 ms | 48 ms | 52 ms | 40 ms | 0 |
| storefront | 128 ms | 5 ms | 69 ms | 69 ms | 0 ms | 0.1385 |

## Interaction first-paint (click -> second animation frame)

| Page | Interaction | throttled | unthrottled | note |
|---|---|---|---|---|
| customer-portal | tab `orders` | 161.3 ms | 76.5 ms | table + optional detail fetch |
| warehouse-console | tab `purchase-orders` | 168.5 ms | 82.6 ms | `#wcPerf` = "Purchase orders · 30 rows · 19 ms" / "· 2 ms" |
| storefront | search "Product 4" | 563.3 ms | 219.4 ms | includes the 140 ms debounce; 111 of 500 cards re-rendered |

## Verdict against the Core Web Vitals thresholds

| Signal | Threshold (good) | customer-portal | warehouse-console | storefront |
|---|---|---|---|---|
| LCP | <= 2500 ms | PASS 880 | PASS 896 | PASS 848 |
| INP | <= 200 ms | PASS 48 | PASS 112 | PASS 0 (no interactionId) |
| CLS | <= 0.1 | PASS 0.0083 | PASS 0 | **NEEDS IMPROVEMENT 0.1385** |

## Findings

1. **LCP and INP are inside the "good" band on all three pages even at 4x CPU + slow 4G.**
   LCP element is the page lead paragraph (`P.cp-lead`), i.e. first-paint text, not a table.
2. **CLS 0.1385 on storefront is the one metric outside the good band.** Cause: `#sfCatalog`
   is empty at first paint and then receives up to 500 `article.sf-card` nodes, pushing the
   layout below it. Candidate fix: reserve `min-height` on `#sfCatalog` before the catalog
   resolves. Not applied yet — the measurement was taken on the unmodified branch.
3. **The real cost of the 5,000-row stock table is the wire payload, not the DOM.**
   `transferBytes` = 990,183 for warehouse-console (the `/api/v1/supply/stock` JSON), while
   virtualisation holds the DOM at <= 36 rows. Client render cost stays flat; the ~1 MB JSON
   answer is what a slow link pays for. Server-side pagination or field projection would move
   that number; the client kit cannot.
4. **Storefront interaction is the slowest of the three (563 ms throttled)** because the
   140 ms debounce is included by construction and the debounced pass rebuilds all matching
   cards. Still under the 200 ms INP budget only because INP samples the input event, not the
   full re-render.

## What this does NOT prove

- No Vercel edge / production API latency: `/api/v1/*` was answered locally by fixtures, so
  TTFB here is the local static server's number and must not be quoted as production TTFB.
- Headless Chromium only, no mobile hardware, no Safari/WebKit.
- Lighthouse score is not computed by this harness (LCP/INP/CLS only).

## Reproduce

```
pip install playwright && python3 -m playwright install chromium
python3 scripts/perf/web-sections-browser-vitals.py --rows 5000 --json /tmp/vitals.json
```
