# Phase 3 World Model — Acceptance Certificate

## Code acceptance (required for merge)

- Module: `backend/src/world-model-operational-phase3.js` installed on `Store`
- Tests: `backend/test/world-model-operational-phase3.test.js`
- Route surface: existing `/api/v1/platform/twin` include extensions only
- Tenant isolation: proven in unit tests (org A cannot resolve org B entities)
- Impact analysis: deterministic BFS over FK edges
- Event correlation: read-only over `activity_log` / `integration_outbox`
- Map bridge: sites/assets/work orders with coordinates for Phase 2 projection

## Production acceptance (separate)

- Not granted by merge alone
- Requires protected production release workflow and live verification

