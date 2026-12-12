# ADR-006 variance — items 109 and 111

ADR-006 (`docs/architecture/ADR-006_GIS_MAP_STACK_DECISION_2026-12-05.md`) recorded two binding
decisions that the shipped Dispatcher Map does not follow. This file records the variance with
exact evidence and the two ways to close it, because closing it is a product decision, not a
refactor.

## What the ADR decided

- Decision 1.1: "The shipped renderer is the dependency-free `backend/web/geomap.js` … No
  third-party basemap SDK is a runtime dependency. This keeps CSP `script-src 'self'` intact."
- Decision 2: **MapLibre GL JS — Deferred**; **Third-party tile CDN — Rejected**, on the stated
  ground that it "sends tenant coordinates to a third party; breaks coordinate privacy."

## What main actually does

| Fact | Evidence on `main` |
|---|---|
| The Dispatcher Map loads MapLibre GL JS | `backend/web/dispatcher-map.js:207` imports the MapLibre module |
| Its style is a third-party tile service | `backend/web/dispatcher-map.html:46` — `data-style-url="https://tiles.openfreemap.org/styles/liberty"` |
| The page CSP whitelists that third party | `backend/src/server.js:1379-1381` hardcodes `https://unpkg.com`, `https://tiles.openfreemap.org`, `https://assets.openfreemap.com` for this one page, bypassing the configured `mapTileOrigin()` |

So for this one page, `script-src 'self'` is not intact and the viewport geometry of an operator's
session is sent to `tiles.openfreemap.org`. That is exactly what Decision 2 rejected.

## Partially closed by this PR

The **script** half is fixed: MapLibre is now vendored and served from our origin, so the page no
longer needs `https://unpkg.com` in `script-src`, `style-src` or `worker-src`. The matching CSP
change is filed for Team 1 in `SECURITY_FINDINGS_RESPONSE.md` because `server.js` is their file.

The **tile** half is not fixed, and cannot honestly be fixed by a file edit in this scope.

## The two ways to close it — an owner decision

**Option A — bring tiles in house (keeps ADR-006 as written).**
Serve a style document and the tiles from `OPSCORE_MAP_TILE_ORIGIN` (already a supported setting,
validated by `backend/src/map-tile-security.js`), and make the page fail closed when no origin is
configured. Cost: someone must operate a tile origin (Martin + a PMTiles archive, which ADR-006
already names), and the Dispatcher Map shows a "no provider configured" state until then. The
existing Dispatcher Map browser acceptance test asserts the openfreemap style loads, so that test
must be changed in the same change.

**Option B — amend ADR-006 to record an accepted exception.**
Keep the OpenFreeMap basemap, state the residual privacy exposure explicitly, and add the
mitigations that make it defensible: never send tenant identifiers to the tile origin, round
viewport geometry, and keep all operational data on the authenticated API. Cost: the ADR's current
`Rejected` verdict has to be rewritten, and item 111's claim changes from "coordinates never leave"
to "coordinates leave to exactly one named origin with these bounds".

Recommendation: **A** for any tenant whose location is the product's sensitive asset, with **B**
accepted only as a time-boxed interim that names OpenFreeMap as a sub-processor. The decision is the
owner's, so it is not taken here and the items stay open in the ledger.
