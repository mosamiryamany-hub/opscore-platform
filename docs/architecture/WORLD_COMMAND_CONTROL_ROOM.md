# OpsCore World Command Control Room

## Product boundary
A standalone geospatial command room for every location- and movement-related workflow: technicians, field teams, delivery couriers, drivers, vehicles, shipments, routes, facilities, warehouses, customer/site locations, assets, geofences, incidents, IoT events, analytics and governed optimization.

## Existing verified repository capabilities at baseline
- `backend/web/dispatcher-map.html/js`: persisted technician appointment check-ins; optional foreground GPS trail API; tenant-authorized spatial features; operational site/asset/work-order projection; geofences; H3 aggregation; OSRM route request contract; Cesium viewer through same-origin owner-hosted 3D Tiles gateway.
- The current page explicitly says this is not continuous GPS or a continuous vehicle feed.
- OSRM route computation requires configured owner-operated `OSRM_BASE_URL`; displayed ETA is not live traffic.
- Cesium requires an owner-hosted 3D Tiles dataset.
- SQL migrations 069, 080 and 087 cover technician location trail persistence; migrations 101-104 cover geofence transition persistence and tenant guards/policy/indexes.
- `infra/world-intelligence/iot` contains MQTT bridge infrastructure contracts; repository presence is not proof that the bridge is deployed or ingesting production telemetry.

## Required bounded workstreams
1. **Unified room shell**: single route, map-first layout, role-aware navigation, command filters, source freshness and explicit source-health states.
2. **Workforce tracking**: consented mobile location session, foreground/background policy per platform, heartbeat, accuracy, last-seen, stale/offline states, opt-out, retention and audit.
3. **Courier and shipment tracking**: courier identity/device binding, assignment/acceptance, pickup, in-transit, stop sequence, proof of delivery, failed delivery/return, customer-safe tracking view.
4. **Fleet and telematics**: vehicle registry, driver assignment, device authentication, telemetry ingestion, trip lifecycle, odometer/health and maintenance events.
5. **Dispatch and routing**: skills/capacity/shift-aware assignment, OSRM route/duration matrix, route constraints, stop optimization, ETA provenance and optional traffic provider adapter.
6. **Spatial operations**: tenant-owned places, facilities, service zones, geofences, H3 aggregation, PostGIS indexes and viewport-bounded queries.
7. **Events and incident response**: geofence transitions with hysteresis/cooldown, stale signal, route deviation, long stop, SLA breach, alert routing and acknowledgement.
8. **Assets and IoT**: asset registry, location source provenance, signed device identity, MQTT ingestion, replay protection, dead-letter/retry and telemetry observability.
9. **Analytics and simulation**: coverage, utilization, first-attempt delivery, travel time, route adherence, scenario planning and explainable recommendations.
10. **Governance**: server-derived tenant identity, RLS, RBAC, least privilege, audit, retention, consent, data minimization, no third-party location egress, approval gates for mutations.

## Release gates (no false closure)
- API contract and DB migration tests for each new domain.
- Tenant A/B isolation and cross-tenant denial for every read/write/stream.
- Device identity, replay/idempotency and rate-limit tests.
- Consent, opt-out, retention and access-audit tests for personnel tracking.
- Browser/mobile producer acceptance tests for location lifecycle (mobile app release remains separately scoped).
- Courier lifecycle E2E from order assignment through proof of delivery and exception/return.
- Fleet telemetry E2E from authenticated device through persisted event and map projection.
- OSRM live integration acceptance against owner-operated service; ETA provenance explicit.
- Geofence transition tests for hysteresis, cooldown, boundary jitter and duplicate events.
- Load/latency tests for viewport queries and event fan-out; no fabricated fixture data in production.
- Production verification of source commit, migrations, runtime services, map asset policy and monitoring before enabling live tracking.

## Privacy and safety constraints
- No tracking before a disclosed, authorized active work session; no hidden employee surveillance.
- Separate operational need, purpose, role and retention window for each location stream.
- Do not send customer/worker coordinates to external map tile, geocoding, analytics or AI providers.
- Use coarse or aggregated data for analytics where possible.
- Mutating actions require server-side authorization, idempotency and audit evidence.


## Consent-bound technician tracking session API (PR implementation)

The backend now defines a foreground-only, consent-bound session lifecycle:

- `POST /api/v1/technicians/tracking-sessions`: requires signed write authorization, an `Idempotency-Key`, `consent: true`, a non-empty `consentVersion`, a purpose from `dispatch | safety | service_execution`, and a duration from 5 to 720 minutes.
- `POST /api/v1/technicians/tracking-sessions/:id/points`: accepts a point only for the authenticated technician's active, unexpired session and persists it through the existing tenant-scoped trail writer.
- `POST /api/v1/technicians/tracking-sessions/:id/stop`: stops the owner's session or permits owner/admin/manager intervention; stop is terminal and audited.
- `GET /api/v1/technicians/tracking-sessions`: self-scoped for technicians; owner/admin/manager can filter within their tenant.

The session record binds organization, technician, purpose, consent timestamp, disclosure version, expiry, status and stop reason. PostgreSQL migration `101_consent_bound_technician_tracking_sessions.sql` forces RLS and applies the tenant accessor. SQLite acceptance creates the equivalent local schema. The server rejects missing consent, unsupported purposes, invalid durations, cross-technician session access, stopped sessions and expired sessions.

**Boundary:** this API is foreground-only. It does not enable background GPS, does not claim courier or fleet telemetry, and does not set the live snapshot's `continuousTracking`, `deliveryTracking` or `fleetTelemetry` flags to true. The existing legacy trail endpoint remains for compatibility; consumers must use the new session-bound endpoint for consent-bound tracking. Native/mobile UI integration remains out of scope and no location collection is activated by merely deploying these routes.
