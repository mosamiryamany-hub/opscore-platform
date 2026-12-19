# OpsCore World Intelligence Fabric — Phase 3 World Model & Operational Intelligence

- Status: **IMPLEMENTED** (projection layer on existing domain tables)
- Baseline: `main` after Phase 2 follow-up (`f293cff57f85…`)
- Principle (ADR-007): existing domain tables remain authoritative; no parallel entity registry; no new migrations required for this phase

## Objective

Move from map-visible entities (Phase 2) to a **unified operational world model** that:

1. Projects typed entities and FK-derived relationships
2. Attaches unified live state (status, observed time, source of truth, confidence, version)
3. Correlates activity/outbox events without inventing causality
4. Performs deterministic impact walks for decision support
5. Bridges coordinate-bearing records into the Phase 2 map projection

## Modules

| Module | Role |
|--------|------|
| `backend/src/world-model-operational-phase3.js` | Schema catalog, operational graph, entity state, event correlation, impact analysis, map bridge |
| Existing `platform-intelligence-layer.js` | Legacy `worldModelGraph` retained; Phase 3 wraps/extends via install order |
| `GET /api/v1/platform/twin` | Same route; new `include` modes only |

## include modes on `/api/v1/platform/twin`

| include | Behavior |
|---------|----------|
| `world-model` | Existing/legacy graph projection |
| `world-model-operational` | Phase 3 graph with unified state |
| `world-model-impact` | Impact analysis (`impactSeed=type:id` or seedType/seedId) |
| `world-model-map` | Coordinate bridge for Phase 2 projection |
| `world-model-events` | Activity/outbox correlation clusters |

## Entity & relationship coverage

Entities: tenant, customer, site, facility, warehouse, store, asset, work_order, order, shipment, technician, appointment, geofence, risk, event, action, evidence  

Relationships are **derived** from existing foreign keys and durable logs (not independently mutable).

Supply-chain tables (`sc_warehouses`, `sc_customer_orders`, `sc_shipments`) are included **when present**; absence is non-fatal.

## Acceptance

1. Unit tests for graph, isolation, state, impact, correlation, map bridge, truncation
2. No new HTTP path (402 inventory preserved)
3. No migration required for Phase 3 projection
4. Tenant isolation: foreign org nodes never appear
5. Production deploy remains a separate certificate

## Explicit non-goals

- Graph database product / Neo4j
- Probabilistic causal inference
- Cesium / H3 / routing (later phases)
- Mobile work
- Production release authorization

