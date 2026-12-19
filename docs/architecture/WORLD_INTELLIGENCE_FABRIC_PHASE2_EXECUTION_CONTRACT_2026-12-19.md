# OpsCore World Intelligence Fabric — Phase 2 Execution Contract

- Baseline at authoring: `main@567c2b875ac90920416b938331031a7a274e1a7f`
- Implementation merge: PR #1169 → `main@7d943c53952e129acdd54c0067ef7c8e4c9b6143`
- Follow-up coverage (six entity feed + facility/store tests + 10k truncation): branch `fix/phase2-operational-coverage-followup-20261219`
- Scope: isolated engineering work; no Production deploy claim from this document alone.
- Status: **IMPLEMENTED AND MERGED** (code + unit gates). Production commercial certification remains a separate evidence gate.

## Source findings

1. The repository has two map surfaces: the dependency-free canvas GeoMap (`backend/web/geomap.js`) and the Dispatcher Map MapLibre surface.
2. The canvas GeoMap already supports technician points, site coordinates, geofence polygons, trails, freshness, accuracy circles, clustering, keyboard controls and optional tiles.
3. The tenant-scoped World Model graph is an authenticated bounded read projection, not a second entity registry. It deliberately omits precise GPS trails and raw geofence geometry.
4. Durable geofence transitions are already persisted with tenant guards, replay protection, ordered observations, geometry evaluation, and entry/exit hysteresis buffers. Do not duplicate this logic in the browser.
5. External tile requests are an explicit privacy boundary. The default must remain no external requests; no provider, CSP, secret, alias, or production setting is changed in this phase.

## Phase 2 objective

Turn existing authorized operational data into a consistent, bounded, typed map projection without creating a competing entity store or adding a new HTTP route.

## Implemented increments

### A. Typed operational layer projection
- Pure adapter: `backend/web/operational-map-projection.mjs`
- Entity types: site, facility, warehouse, store, asset, work_order
- Stable typed feature IDs and strict display property allowlist
- Rejects invalid, non-finite, out-of-range, missing, and (0,0) placeholder coordinates
- Never includes tenant IDs, emails, credentials, or internal authorization metadata in feature properties
- Geofence geometry remains on its authenticated endpoint

### B. Bounded rendering and stale-response safety
- Configurable hard feature ceiling (default 1,000) with deterministic truncation metadata
- Request sequence gates so older responses cannot overwrite newer state
- Layer cleared on authorization, network, parse, or schema failure
- Dense operational points clustered; polygon/line GIS layers remain separately toggleable

### C. Tenant and privacy boundaries
- Reads use existing authenticated same-origin `/api/v1/map/viewport` only
- No new unauthenticated route or browser-supplied tenant selector
- Zero third-party map asset default remains the browser acceptance invariant

### D. Spatial correctness and performance
- Longitude/latitude order and EPSG:4326 preserved at API boundaries
- Antimeridian-crossing viewports split via existing `splitViewportBounds`
- Pure projection of 10k synthetic points truncates to ceiling under a 2s unit budget
- Great-circle distance is never described as road distance, route, or ETA

### E. Viewport data coverage
Operational features are projected from the **full** viewport payload:
1. `sites` rows from the sites table
2. PostGIS `spatial_features` rows whose `entity_type` is one of the six operational types
3. Work-order coordinates derived from authorized appointment check-ins

## Acceptance gates

1. Pure unit tests: schema, coordinates, allowlist, facility/store, all six PostGIS entity types, viewport collector, truncation, 10k budget, stale ordering, failure-clear helper, tenant privacy — **required**
2. Tenant isolation browser/PostGIS e2e on PR path — **required before merge**
3. Existing API route inventories unchanged — **required**
4. Production commercial deploy, domain alias, and live `/api/verify/release` — **separate certificate** (not granted by Phase 2 merge alone)

## Explicit exclusions

- No mobile/Android/iOS work in this phase
- No Production migration, Vercel alias, CSP, secret, or external tile activation from this contract
- No Cesium/3D Tiles, H3, IoT/SCADA, road-routing provider, or autonomous actions in this increment

## Certification separation

| Certificate | Meaning | Phase 2 merge grants? |
|-------------|---------|------------------------|
| Code merge on `main` | Implementation + unit/CI gates | Yes (PR #1169 and follow-ups) |
| Preview/disposable Postgres acceptance | Isolated RLS/HTTP evidence | Yes when CI jobs succeed |
| Commercial Production deploy | Domain alias + signed release + live acceptance | **No** — requires AUTHORIZE_PRODUCTION_RELEASE path |

