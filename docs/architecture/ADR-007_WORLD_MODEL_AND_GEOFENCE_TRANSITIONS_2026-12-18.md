# ADR-007 — World Model Read Projection and Durable Geofence Transitions

- Date: 2026-12-18
- Status: Accepted as an implementation contract; runtime acceptance pending
- Scope: World Intelligence Fabric foundation, geofence lifecycle and operational-twin integration

## Context

OpsCore already owns customers, sites, assets, work orders, appointments, users, geofences, technician assignments, spatial features and operational-twin snapshots in tenant-scoped domain tables. A second persisted entity registry would create competing sources of truth and synchronization risk.

The existing geofence APIs evaluate polygons, but a durable enter/exit/dwell lifecycle requires replay-safe state, ordered observations, tenant-bound persistence and an auditable event record.

## Decision 1 — World Model identity

1. Existing domain tables remain authoritative. No parallel world-entity table is introduced by this increment.
2. The World Model graph is exposed as an optional bounded projection on the existing authenticated `GET /api/v1/platform/twin?include=world-model` route. It reads existing customer, site, asset, work-order, appointment, user, geofence and technician-assignment records.
3. Node IDs are stable typed references to source rows. Edges are derived from existing foreign keys/assignments and are not independently mutable.
4. Graph responses are tenant-filtered, bounded, and report truncation. They omit email, precise GPS trails and raw geofence geometry.
5. The graph is a relational projection, not a claim that a dedicated graph database or full semantic knowledge graph is deployed. No new HTTP path is added, preserving the existing 402-route API inventory and 68-route signed-context inventory.

## Decision 2 — Geofence transition lifecycle

1. Observations use the existing signed `POST /api/v1/geofences/dynamic-events` route with `transitionObservation: true`; history uses the existing `GET /api/v1/geofences?view=transitions` route. The server evaluates the observation point against the stored polygon; clients cannot assert an inside/outside result.
2. Per-geofence policy is persisted with the geofence and validated at write time. Defaults: two consecutive samples, 1,000 ms debounce, 5,000 ms dwell, 256 replay IDs, 10 m entry buffer and 15 m exit buffer.
3. Entry requires the point to be inside and at least the configured entry-buffer distance from the boundary. Once inside, the subject remains inside while within the larger exit buffer, including small GPS excursions outside the polygon.
4. A stable transition still requires the configured sample count and elapsed debounce interval. Dwell is emitted once per confirmed visit. Out-of-order samples are rejected.
5. State and emitted events are written atomically. PostgreSQL uses a tenant/geofence/subject transaction advisory lock; SQLite uses a write transaction.
6. Event IDs are deterministic. Replayed sample IDs do not create duplicate events. State and event payload hashes are checked on read.
7. PostgreSQL transition tables use ENABLE + FORCE RLS, runtime least-privilege grants, and composite tenant foreign keys to the same geofence and membership. Runtime event history is append-only.
8. Per-geofence policy bounds are validated: sample debounce 1–20; debounce duration 0–3,600,000 ms; dwell 0–86,400,000 ms; replay window 16–4,096; entry buffer 0–1,000 m; exit buffer at least entry and at most 2,000 m.

## Decision 3 — Operational Twin integration

Geofence enter/exit/dwell event counts are incorporated into the existing operational-twin snapshot and signal summary. The twin continues to represent deterministic operational state; this does not establish continuous physical telemetry, calibrated physics, BIM/IFC federation, or a production 3D twin.

## Decision 4 — Routing boundary

The existing OSRM route endpoint remains optional and disabled unless an operator configures a validated provider endpoint. Without a configured provider, great-circle distance must not be represented as road distance or ETA. No external routing provider is enabled by this ADR.

## Consequences and acceptance gates

- PostgreSQL migrations 101–103 create transition persistence, tenant constraints and per-geofence policy; SQLite migrations 40–42 provide test/development parity.
- Acceptance requires exact-head CI, fresh PostgreSQL 18/PostGIS migration application, RLS and composite-FK negative tests, concurrent observations, replay/out-of-order/restart behavior, hysteresis boundary cases, and authenticated HTTP tests.
- Browser acceptance must prove tenant isolation, keyboard/touch/RTL behavior and that external map assets remain disabled by default.
- Production acceptance requires a separately approved deployment and production evidence binding. This ADR and a green Preview/CI run do not certify Production.
- H3 indexing, a dedicated graph database, sensor/IoT ingestion, BIM/IFC federation, calibrated simulation, external KMS/HSM sealing and live road-routing remain deferred pending measured need, ADRs, provider contracts and acceptance evidence.
