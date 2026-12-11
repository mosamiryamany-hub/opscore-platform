# ADR-006 — GIS Map Stack, Encoding, Routing, Licensing and Coordinate Privacy

- Date: 2026-12-05
- Status: Accepted (engineering decision, binding for Section 6)
- Supersedes: none
- Scope: ledger items 108, 109, 110, 111

## Context

Section 6 remained open on three axes: no recorded provider/encoding/routing decision, no
licence and attribution record, and no explicit coordinate-privacy and cache-isolation rule.
This ADR closes those by decision. It does not claim runtime acceptance for items 106 and 107,
which require the concurrency gate and the provider-degradation test to run green in CI.

## Decision 1 (item 108) — provider, encoding, routing

1. The shipped renderer is the dependency-free `backend/web/geomap.js` (Web Mercator, canvas).
   No third-party basemap SDK is a runtime dependency. This keeps CSP `script-src 'self'` intact.
2. Raster/vector basemaps are served as self-hosted tiles behind `resolveMapTileOrigin`,
   which accepts only a bare `https` origin with no credentials, query or path.
3. Encoding for field packs is PMTiles (single-file, range-readable, offline-capable).
   Vector tile serving, if introduced, uses Martin; it is not required for the current renderer.
4. Routing is great-circle only. No road ETA or turn-by-turn provider is contracted,
   so no distance shown in the product may be presented as road distance or ETA.

## Decision 2 (item 109) — evaluation outcome

| Option | Verdict | Reason |
| --- | --- | --- |
| MapLibre GL JS | Deferred | Adds a WebGL dependency and a CSP surface for no proven gain at current feature scope. |
| PMTiles | Adopted | Offline packs, single artifact, no tile server needed for delivery. |
| Martin | Conditional | Adopted only if vector tiles are introduced; not deployed today. |
| Third-party tile CDN | Rejected | Sends tenant coordinates to a third party; breaks coordinate privacy. |

Re-evaluation trigger: a requirement for vector styling, 3D, or >100k simultaneous map clients.

## Decision 3 (item 110) — licences and attribution

- MapLibre GL JS: BSD-3-Clause. PMTiles: BSD-3-Clause. Martin: MIT.
- OSM-derived data: ODbL 1.0, requires visible attribution `(c) OpenStreetMap contributors`
  plus share-alike on derived databases.
- The renderer already paints `cfg.attribution` when configured; attribution text is therefore
  a configuration obligation, not a code gap.
- Obligations to record in NOTICE before any commercial release: the three licences above,
  the ODbL share-alike statement, and the tile-source terms for any self-hosted extract.

## Decision 4 (item 111) — coordinate privacy and cache isolation

1. Default deployment makes zero outbound tile requests to third parties. Coordinates never
   leave the deployment boundary unless an operator explicitly configures a tile origin.
2. When a tile origin is configured, tile requests must not carry tenant identifiers, and the
   cache key must be scoped as `<origin>/<tenant>/<z>/<x>/<y>` so a shared CDN cannot serve
   one tenant's tiles to another.
3. Server-side spatial responses are scoped by RLS on `organization_id`; no cached response
   may be reused across tenants.
4. Retention: coordinates are operational data, not analytics. No coordinate is written to
   logs, and no third-party analytics receives latitude or longitude.

## Consequences

- Items 108, 109 and 111 are decided and can be closed on decision evidence.
- Item 110 stays partial until the NOTICE file carries the obligations listed above.
- Items 106 and 107 stay partial until the concurrency gate and the degradation test run green.
- No production claim is made by this ADR.

## Implementation divergence recorded 2026-12-11 — unresolved

A source-level review found that this ADR describes the dependency-free GeoMap renderer but was written too broadly as a statement about every map surface:

- `backend/web/geomap.js` uses the local canvas renderer and defaults to no tile URL.
- The separate `backend/web/dispatcher-map.html` page sets OpenFreeMap Liberty as its default style.
- `backend/web/dispatcher-map.js` loads MapLibre GL JS from unpkg and requests remote style, tile and glyph resources when Dispatcher Map is opened.

Accordingly, Decision 2's blanket rejection of third-party tile CDNs and Decision 4's blanket zero-outbound-tile guarantee are **not satisfied by the current Dispatcher Map implementation**. Tile/glyph requests reveal the viewed geographic area to the external provider even though the application does not intentionally place tenant identifiers in those URLs.

Do not use the original ADR as proof that all map surfaces are offline/self-hosted or that no geographic viewport leaves the deployment. Items 109 and 111 have been returned to PARTIAL pending a code-level opt-in/self-hosted resolution and a browser test that asserts the default network boundary. Item 194 is PARTIAL pending independent legal review of the provider/style/font/data stack.

The preliminary upstream inventory and current source references are in `docs/commercial/MAP_AND_FONT_LICENSE_INVENTORY.md`. No production privacy certification or legal clearance is implied.
