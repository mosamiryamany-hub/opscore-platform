# OpsCore World Intelligence Fabric — Phase 1 Implementation

- Baseline: `main@567c2b875ac90920416b938331031a7a274e1a7f`
- Working branch: `feat/world-intelligence-fabric-phase1-20261219`
- Status: **INCREMENTAL IMPLEMENTATION — NOT PRODUCTION CERTIFICATION**

## Source-backed assessment

The repository already contains meaningful foundations:

- PostgreSQL/PostGIS tenant-scoped spatial features and signed viewport reads (migrations 074–075).
- Persisted geofence transition lifecycle, tenant guards, policy and indexes (migrations 101–104).
- A bounded relational World Model projection on the existing authenticated platform twin route.
- A dispatcher surface for persisted check-ins, authorized GIS viewport features and foreground-only technician trails.
- A dependency-free canvas GeoMap and a separate optional MapLibre dispatcher renderer.

The map stack is not yet a unified World Intelligence Fabric. The dispatcher renderer can load MapLibre, styles, glyphs and tiles from external origins only after explicit deployment opt-in. This is an important privacy boundary: a remote tile provider can infer the viewed viewport. The default remains disabled; this increment does not enable an external provider or alter CSP.

## Phase 1 change

The dispatcher map now has a tenant geofence overlay:

- Reads only the existing authenticated `GET /api/v1/geofences` endpoint.
- Uses the current session and same-origin request helper (`credentials: same-origin`, `cache: no-store`).
- Renders only enabled geofences with validated GeoJSON geometry through the existing allowlisted GeoJSON converter.
- Exposes a dedicated visibility control and feature count.
- Clears the layer on request failure; never fabricates sample geometry.
- Keeps geofence geometry out of tile URLs, external map requests and analytics.
- Does not expose transition payloads, subject IDs or raw GPS trails to map providers.

## Remaining engineering increments

1. **World Model layers:** add typed, bounded map projections for sites, facilities, warehouses, stores, assets and work orders using existing tenant-authorized APIs; do not create a competing entity registry.
2. **Spatial performance:** measure PostGIS viewport plans, GiST indexes, antimeridian handling, H3 only where a benchmark demonstrates value, and bounded vector-tile delivery.
3. **Self-hosted map stack:** pin MapLibre/PMTiles assets locally, choose a licensed/self-hosted tile source, record all NOTICE obligations and keep external requests disabled by default.
4. **Routing adapter:** keep great-circle distance clearly labeled; add Valhalla/OSRM only behind a provider contract, tenant-safe adapter, timeout/circuit-breaker and acceptance tests.
5. **3D scene:** introduce CesiumJS/3D Tiles as an optional isolated surface after asset/LOD budgets and browser/device performance gates are defined.
6. **Operational intelligence:** connect geofence enter/exit/dwell events to operational-twin signals and approved decision proposals; no autonomous execution without owner/role approval.
7. **Acceptance:** tenant A/B isolation, RLS-negative tests, browser RTL/touch/keyboard, no third-party network requests by default, tile attribution, 100k spatial entities and 1M event load profile, P95 targets, and exact-SHA Preview/Production evidence.

## Explicit non-goals in this increment

- No Production database migration or data mutation.
- No change to Production deployment, map provider settings, CSP or secrets.
- No mobile application scope.
- No claim that H3, live road routing, Cesium, 3D Tiles, IoT/SCADA or predictive simulation are deployed.
- No claim of legal clearance for external map/style/font providers.

## Acceptance gate

The branch must pass the existing OpsCore CI, dispatcher map browser acceptance, geospatial/tenant boundary tests and relevant PostgreSQL 18/PostGIS gates before merge. Production rollout requires a separate protected deployment and privacy review.
