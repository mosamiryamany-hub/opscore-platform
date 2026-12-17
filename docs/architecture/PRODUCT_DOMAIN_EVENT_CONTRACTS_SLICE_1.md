# Product-domain event contracts — slice 1

This folder defines versioned JSON Schema contracts for the three independently
owned OpsCore product domains:

- Warehouse Intelligence publishes sanitized inventory availability.
- Global Commerce publishes submitted commercial orders.
- Customer Experience publishes opened customer-service cases.

All event envelopes carry event ID, schema version, event time, tenant ID,
aggregate ID, correlation and causation IDs, and a fixed producer identity.
Unknown envelope and payload fields are rejected by schema.

## Ownership and data minimization

The WMS availability projection intentionally exposes a coarse availability
band, not warehouse/bin identifiers, supplier cost, ledger rows or exact
internal stock. Commerce order events carry commercial totals and customer
references, not warehouse ledger data or payment credentials. Customer case
events carry service workflow metadata, not inventory, supplier or payment
secrets.

## Important implementation boundary

These are schemas, not a claim that event transport is live. Transactional
outbox/inbox persistence, authenticated publisher/consumer identities,
idempotent processing, replay, dead-letter handling, schema compatibility,
service-specific token audiences, independent data ownership and release
pipelines remain required under issue #1106. No current route is silently
rewired by adding these contracts.

Run the structural contract test with:
node --test backend/test/product-domain-event-contracts.test.js
