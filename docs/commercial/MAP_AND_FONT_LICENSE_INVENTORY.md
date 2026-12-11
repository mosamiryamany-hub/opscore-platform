# Map and Font Third-Party Inventory — OpsCore

- Reviewed against source tree: `main@62b2063ee57b16e9af44d80a60053b0f1713bd82`
- Review date: 2026-12-11
- Status: **PRELIMINARY ENGINEERING / LICENCE INVENTORY — NOT LEGAL CLEARANCE**
- Related item: closure ledger item 194
- Related decision: `docs/architecture/ADR-006_GIS_MAP_STACK_DECISION_2026-12-05.md`

## 1. Actual runtime paths found

The repository has two different map paths; they must not be conflated:

1. `backend/web/geomap.js` is the dependency-free canvas renderer. Its `map-config.js` default has no tile URL.
2. `backend/web/dispatcher-map.html` is a separate advanced Dispatcher Map page. It sets `data-style-url="https://tiles.openfreemap.org/styles/liberty"`. `backend/web/dispatcher-map.js` dynamically loads MapLibre GL JS from the unpkg CDN and initializes that style. The server CSP permits the OpenFreeMap tile/assets/font origins and unpkg.

Therefore the ADR-006 statement that the *default deployment* makes zero third-party tile requests is true only for the dependency-free GeoMap path; it is **not true for the Dispatcher Map page**. Opening Dispatcher Map sends viewport-derived tile/glyph requests to OpenFreeMap. The provider can infer the viewed geographic area from those requests. No tenant identifier is intentionally placed in the tile URL, but this is still an external location disclosure.

The repository tree contains no bundled `.ttf`, `.otf`, `.woff` or `.woff2` font files. The Dispatcher Map style nevertheless references remote glyph/font resources.

## 2. Components and identified licence/terms

| Layer | Component / service | Identified licence or terms | Required treatment / unresolved point |
|---|---|---|---|
| Browser renderer | MapLibre GL JS (runtime-loaded from unpkg; current source reference is 6.20.0) | BSD-3-Clause | Preserve upstream copyright and licence text. Runtime CDN use is not represented as a bundled npm component in the current SBOM. |
| Public tile/style service | OpenFreeMap public instance, Liberty style | OpenFreeMap project MIT; public service Terms of Service | Commercial use is stated as allowed. Public service is provided as-is, without warranties or SLA; it may be discontinued. Cloudflare may process requests. Do not treat the public service as a production SLA. |
| Tile schema / cartography | OpenMapTiles | Code: BSD-3-Clause; design/schema cartography: CC-BY-4.0 | Visible credit is required, normally `© OpenMapTiles © OpenStreetMap contributors`. |
| Style design | OSM Liberty | Derived design includes CC-BY-3.0 attribution lineage and OpenMapTiles CC-BY-4.0 design obligations | Preserve the style attribution and source links; legal reviewer must confirm the precise derivative-work treatment for the deployed style version. |
| Map data | OpenStreetMap | Open Data Commons Open Database License (ODbL 1.0) | Visible attribution and ODbL notice/link are required; share-alike obligations may apply to adapted databases. |
| Map glyph font | Roboto | Apache License 2.0 | Preserve copyright and Apache-2.0 licence text/notice where distributed or bundled. In this implementation glyphs are remote; no font binary is bundled in this repository tree. |
| Map icons | Maki POI icon set | CC0 1.0 Universal | No attribution requirement under CC0; preserve provenance in this inventory. |

## 3. Required visible attribution

For a public browsable map using this stack, the safe default attribution string is:

`© OpenFreeMap © OpenMapTiles © OpenStreetMap contributors`

The map must also make the OpenStreetMap ODbL licence information accessible, e.g. by linking the OpenStreetMap copyright page. Verify the actual rendered attribution control in a browser against the deployed style; a CSP allowlist or a source-code string alone is not proof that users can see it.

## 4. Provider operational and privacy boundary

OpenFreeMap's published terms (last updated 2026-11-24) state that the service is free and commercial use is allowed, but the service is provided as-is, without warranty; the provider may discontinue it, and Cloudflare may be used as a CDN. The published site also states that it does not offer an SLA or personalized support. Its privacy policy says default access logs omit IP addresses, while error logs may contain an IP address and requested URL for up to seven days; during security incidents temporary IP logging may be enabled for up to 30 days. Cloudflare may collect information under its own privacy policy.

This is a public third-party dependency. It is not equivalent to self-hosted/offline tiles and it is not covered by OpsCore's production support policy. Before production/customer use, the operator must explicitly accept the provider/privacy boundary or replace the default with a self-hosted/contracted provider. Tenant coordinates or identifying data must never be added to tile URLs or referrers.

## 5. Required follow-up before closure

1. Reconcile ADR-006 and NOTICE with the actual Dispatcher Map runtime path.
2. Verify visible attribution in the browser E2E test and preserve the exact style/provider version used.
3. Decide whether OpenFreeMap is an explicitly approved external provider for customer/production deployments or whether Dispatcher Map must default to self-hosted/offline tiles.
4. Have qualified counsel review the exact OpenFreeMap terms, OSM ODbL obligations, OpenMapTiles/OSM Liberty design licences, Roboto Apache-2.0 notice and the commercial distribution model.
5. Record the reviewer, review date, approved scope and any conditions. This document does not substitute for that review.

## 6. Sources

- OpenFreeMap public service and commercial-use statement: https://openfreemap.org/
- OpenFreeMap Terms of Service (last updated 2026-11-24): https://openfreemap.org/tos/\n- OpenFreeMap Privacy Policy (last updated 2026-12-05): https://openfreemap.org/privacy/
- OSM Liberty style licence and attribution: https://github.com/openmaptiles/osm-liberty-gl-style/blob/gh-pages/LICENSE.md
- OpenMapTiles code/design licence: https://github.com/openmaptiles/openmaptiles/blob/master/LICENSE.md
- OpenStreetMap copyright and ODbL: https://www.openstreetmap.org/copyright
- MapLibre GL JS BSD-3-Clause licence: https://github.com/maplibre/maplibre-gl-js/blob/main/LICENSE.txt
- Roboto Apache-2.0 licence: https://github.com/openmaptiles/fonts/blob/master/roboto/LICENSE.txt

**No legal conclusion is made.** This inventory records public upstream statements and the repository's observed runtime references; it is not a legal opinion, sublicence, distribution grant, or commercial clearance.
