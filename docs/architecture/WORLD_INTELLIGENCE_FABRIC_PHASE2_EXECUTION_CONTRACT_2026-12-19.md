# OpsCore World Intelligence Fabric — Phase 2 Execution Contract

- Baseline: `main@567c2b875ac90920416b938331031a7a274e1a7f`
- Working branch: `feat/world-intelligence-fabric-phase2-map-projection-20261219`
- Scope: isolated engineering work only; no writes to `main`, no changes to the team's PR #1165 branch.
- Status: execution contract; not implementation or production certification.

## Source findings

1. The repository has two map surfaces: the dependency-free canvas GeoMap (`backend/web/geomap.js`) and the separate Dispatcher Map MapLibre surface.
2. The canvas GeoMap already supports technician points, site coordinates, geofence polygons, trails, freshness, accuracy circles, clustering, keyboard controls and optional tiles.
3. The tenant-scoped World Model graph is an authenticated bounded read projection, not a second entity registry. It deliberately omits precise GPS trails and raw geofence geometry.
4. Durable geofence transitions are already persisted with tenant guards, replay protection, ordered observations, geometry evaluation, and entry/exit hysteresis buffers. Do not duplicate this logic in the browser.
5. External tile requests are an explicit privacy boundary. The default must remain no external requests; no provider, CSP, secret, alias, or production setting is changed in this phase.

## Phase 2 objective

Turn existing authorized operational data into a consistent, bounded, typed map projection without creating a competing entity store or adding a new HTTP route.

## Required implementation increments

### A. Typed operational layer projection
- Build a pure projection adapter over existing authorized source responses.
- Support only source-backed entities with validated coordinates: sites/facilities, warehouses/stores, assets, and work-order locations.
- Keep stable typed feature IDs and a strict allowlist of display properties.
- Reject invalid, non-finite, out-of-range, missing, or (0,0) placeholder coordinates; do not infer locations from names or addresses in the browser.
- Never include tenant IDs, emails, credentials, raw event payloads, precise technician trails, or internal authorization metadata in feature properties.
- Keep geofence geometry on its existing authenticated endpoint and do not duplicate transition state.

### B. Bounded rendering and stale-response safety
- Enforce a configurable hard feature ceiling and deterministic truncation metadata.
- Use request sequence/version checks so older responses cannot overwrite newer viewport state.
- Clear a layer on authorization, network, parse, or schema failure; never retain stale cross-tenant geometry.
- Cluster dense point layers and keep polygon/line layers separately toggleable.
- Preserve RTL, keyboard, touch, reduced-motion and accessible labels.

### C. Tenant and privacy boundaries
- All reads must use existing authenticated same-origin APIs and existing session/tenant authorization.
- No new unauthenticated route, browser-supplied tenant selector, or external coordinate transmission.
- No external map asset/provider defaults; zero third-party requests remains the default browser acceptance invariant.
- Any future provider requires a separate ADR, legal/licence review, explicit operator opt-in, attribution, exact-origin policy and tenant-safe cache isolation.

### D. Spatial correctness and performance
- Preserve longitude/latitude order and EPSG:4326 at API boundaries.
- Handle antimeridian-crossing viewport bounds explicitly; never normalize a crossing box into a world-spanning query.
- Keep viewport queries parameterized and tenant-scoped; inspect PostGIS EXPLAIN plans and GiST usage before adding indexes.
- Benchmark representative 10k/100k feature datasets before introducing H3 or vector-tile infrastructure.
- Never describe great-circle distance as road distance, route, or ETA.

## Acceptance gates before proposing merge

1. Pure unit tests: schema validation, coordinate validation, property allowlist, truncation determinism, antimeridian bounds and stale-response ordering.
2. Tenant isolation: two-tenant positive/negative tests proving no feature or cached result crosses tenant boundaries.
3. Browser tests: default zero external requests, layer failure clears data, RTL/keyboard/touch controls, accessibility labels and large-dataset responsiveness.
4. PostgreSQL 18/PostGIS tests: parameterized viewport reads, tenant RLS, GiST query plan evidence and bounded response size.
5. Existing API route inventories remain unchanged; no new signed route or migration is introduced without a separately reviewed requirement.
6. CI must pass on this branch head. No Production claim follows from local or Preview evidence.

## Explicit exclusions

- No modification of `main` or PR #1165.
- No mobile/Android/iOS work.
- No Production migration, deploy, Vercel alias, CSP, secret or provider configuration changes.
- No Cesium/3D Tiles, H3, IoT/SCADA, road-routing provider, autonomous actions, or external tile service activation in this increment.
