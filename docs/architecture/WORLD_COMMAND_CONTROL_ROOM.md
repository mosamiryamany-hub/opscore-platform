# OpsCore World Command Control Room

## Product boundary
A standalone geospatial command room for every location- and movement-related workflow: technicians, field teams, delivery couriers, drivers, vehicles, shipments, routes, facilities, warehouses, customer/site locations, assets, geofences, incidents, IoT events, analytics and governed optimization.

## Existing verified repository capabilities at baseline
- `backend/web/dispatcher-map.html/js`: persisted technician appointment check-ins; optional foreground GPS trail API; tenant-authorized spatial features; operational site/asset/work-order projection; geofences; H3 aggregation; OSRM route request contract; Cesium viewer through same-origin owner-hosted 3D Tiles gateway.
- The current page explicitly says this is not continuous GPS or a continuous vehicle feed.
- OSRM route computation requires configured owner-operated `OSRM_BASE_URL`; displayed ETA is not live traffic.
- Cesium requires an owner-hosted 3D Tiles dataset.
- SQL migrations 069, 080 and 087 cover technician location trail persistence; migrations 101-104 cover geofence transition persistence and tenant guards/policy/indexes. PR #1180 adds PostgreSQL migration 117 for consent-bound technician sessions and SQLite migration 114 with the same membership-bound tenant foreign key; it adds PostgreSQL migration 118 for delivery operations and SQLite migration 113 for the equivalent delivery schema.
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

The session record binds organization, technician, purpose, consent timestamp, disclosure version, expiry, status and stop reason. PostgreSQL migration `117_consent_bound_technician_tracking_sessions.sql` forces RLS and applies the tenant accessor. SQLite migration `114_consent_bound_technician_tracking_sessions.sql` applies the matching composite foreign key to `(technician_id, organization_id) -> memberships(user_id, organization_id)`; legacy SQLite tables are rebuilt to enforce the same membership boundary. The server rejects missing consent, unsupported purposes, invalid durations, cross-technician session access, stopped sessions and expired sessions.

A session point requires an ISO timestamp within the server freshness window (not more than 60 seconds in the future or 15 minutes old), accuracy from 0 to 1,000 metres, and a stable client event ID. Replays with a changed point payload are rejected. The response labels browser coordinates `browser_geolocation_unverified`: browser GPS is client-reported, not hardware-attested.

**Boundary:** this API is foreground-only and user-initiated. It does not enable background GPS, does not claim courier or fleet telemetry, and does not set the live snapshot's `continuousTracking`, `deliveryTracking` or `fleetTelemetry` flags to true. The existing legacy trail endpoint remains for compatibility; consumers must use the new session-bound endpoint for consent-bound tracking. Native/mobile UI integration remains out of scope and no location collection is activated by merely deploying these routes.


## Delivery and fleet registry API (PR implementation)

- GET/POST /api/v1/delivery/agents lists or creates a courier bound to an existing organization membership.
- GET/POST /api/v1/delivery/vehicles lists or creates tenant-owned fleet records. Non-manager reads are restricted to vehicles currently assigned to that courier.
- GET /api/v1/delivery/shipments returns tenant-scoped shipment assignments; courier reads are restricted to their own assignments.
- POST /api/v1/delivery/shipments/:id/assign assigns a shipment to an active courier and optional vehicle. A partial unique index prevents concurrent active assignments.
- GET /api/v1/delivery/assignments/:id and POST /api/v1/delivery/assignments/:id/transition expose the tenant-scoped lifecycle. Supported states include assigned, accepted, picked_up, in_transit, delivered, failed, returned and cancelled. Writes use idempotency keys; event rows are immutable.
- PostgreSQL migration 118 enables and forces RLS on all four delivery tables, with a restrictive tenant policy. SQLite migration 113 provides equivalent local constraints and immutable-event triggers.

**Boundary:** the API supports the assignment and status lifecycle, including failure, retry and return. It does not yet provide proof-of-delivery evidence capture, courier GPS, authenticated vehicle telemetry, device binding or a live fleet map projection. The control-room delivery panel reads these APIs and does not fabricate location data.


## Tenant-pinned privacy retention execution

A dedicated operator-invoked worker is available as `npm run privacy:retention:run -- --organization=<tenant-id>`. It requires exactly one tenant identifier, binds PostgreSQL execution to that tenant through the system database context, applies the configured location/session/fleet retention windows, and persists the purge receipt through `purgeExpiredForTenant`. It does not enumerate tenants or perform a cross-tenant purge.

Migration `121_privacy_purge_receipt_runtime_grant.sql` grants only `INSERT` on `privacy_purge_runs` to `opscore_runtime` and fails closed unless forced RLS, the `opscore_current_tenant()` policy, and the runtime insert privilege are all present. The matching regression contract is `backend/test/privacy-retention-postgres-migration.test.js`.

This command is not evidence of a deployed scheduler. Production operations must schedule it independently for each authorized tenant (for example, through an owner-managed scheduler) and retain the resulting tenant-scoped purge receipts. Do not enable it as a production schedule until the PostgreSQL 18 acceptance job verifies the actual role, RLS policies, and receipt persistence.


## Advisory technician dispatch planning

The control room exposes the existing deterministic field-dispatch planner through the tenant-scoped work-order candidate read route:

- `GET /api/v1/work-orders/:id/dispatch-candidates?plan=true`
- Candidate ranking considers the planner's available skill match, distance, active appointment load, availability, and work-order priority inputs.
- The result is advisory. It must report `humanApprovalRequired: true` and `automaticExecution: false`; the read route must not mutate work-order assignments, appointments, notifications, or external systems.
- This does not claim shift-roster coverage, route-optimized ETA, technician van-stock readiness, or live GPS. Those remain separate acceptance items until backed by persisted contracts and real operational evidence.
