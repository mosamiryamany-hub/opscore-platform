
## 6. What was actually run on 2026-12-18 (Chromium only, production URL)

Base URL: `https://opscore-platform.vercel.app` (production). Engine: Playwright Chromium `chromium-1255`. WebKit `webkit-2388` binary is downloaded but cannot launch on this host, so the iOS lane below is a **viewport + user-agent emulation inside Chromium**, not a Safari/iOS run.

| Lane | Pages loaded | HTTP 200 | axe WCAG 2.1 A/AA violations | console errors (per page) | failed requests | horizontal overflow | touch targets < 48px / total |
|---|---|---|---|---|---|---|---|
| `android-pixel7` | 8 | 8 | 0 | 1–4 | 0 | 0 | 70 / 171 |
| `ios-iphone14-viewport-in-chromium` | 8 | 8 | 0 | 1–4 | 0 | 0 | 70 / 171 |

Per-page touch-target measurement (Android lane / iOS lane are identical because the DOM is the same):

| Path | < 48px targets / interactive | axe violations |
|---|---|---|
| `/` | 14 / 21 | 0 |
| `/portal.html` | 3 / 3 | 0 |
| `/store.html` | 7 / 8 | 0 |
| `/supply-chain.html` | 7 / 74 | 0 |
| `/dispatcher-map.html` | 6 / 6 | 0 |
| `/control-plane.html` | 13 / 26 | 0 |
| `/contact-center-room.html` | 19 / 31 | 0 |
| `/offline.html` | 1 / 2 | 0 |

Console-error samples observed (text captured from the browser console):

- `Failed to load resource: the server responded with a status of 401 ()` (x22)
- `Executing inline script violates the following Content Security Policy directive 'script-src 'self''. Either the 'unsafe` (x8)

### Reading of these numbers

- **axe: 0 violations of WCAG 2.1 A/AA across 16 page loads** — accessibility rules on the served markup pass in Chromium.
- **Touch targets below 48px exist on every surface** (worst: `/contact-center-room.html` 19 of 31, `/` 14 of 21, `/control-plane.html` 13 of 26). This is a measured parity/accessibility gap against the 48dp acceptance rule, recorded here, not waived.
- **Console errors on every page (1–4)** are runtime messages emitted at load; they are recorded as observed without being classified as harmless. Nothing was suppressed.
- **No horizontal overflow** at 412×915 or 390×844; **0 failed requests**.
- This lane proves the **web surface** renders and behaves at phone sizes on Chromium. It does **not** prove any native Android or iOS item.
