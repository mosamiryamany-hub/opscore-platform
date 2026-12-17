# Module domain event contracts — slice 1 (unified OpsCore)

OpsCore is **one product**. Warehouse (WMS), Commerce (storefront), and Customer
Experience are **internal modules** with clear ownership of data and APIs —
not independent products, releases, or deployments.

This folder defines versioned JSON Schema contracts for cross-module events
inside the single OpsCore runtime:

- **WMS** publishes sanitized inventory availability for Commerce consumption.
- **Commerce** publishes submitted commercial orders for fulfillment and CX.
- **Customer Experience** publishes opened service cases correlated to orders.

All event envelopes carry event ID, schema version, event time, tenant ID,
aggregate ID, correlation and causation IDs, and a fixed module producer
identity. Unknown envelope and payload fields are rejected by schema.

## Ownership and data minimization

The WMS availability projection exposes a coarse availability band, not
warehouse/bin identifiers, supplier cost, ledger rows, or exact internal stock.
Commerce order events carry commercial totals and customer references, not
warehouse ledger data or payment credentials. Customer case events carry
service workflow metadata, not inventory, supplier, or payment secrets.

## Implementation boundary

These are schemas and OpenAPI module surfaces, not a claim that event bus
transport is live end-to-end. Transactional outbox/inbox, authenticated
publishers, idempotent consumers, replay, and dead-letter handling remain
required before declaring event-driven integration COMPLETE.

WMS remains the **sole writer** of inventory quantities, reservations, and the
movement ledger. Commerce and Customer Experience must consume WMS through
versioned module contracts — they must not write stock balances directly.

Run structural tests with:

```bash
node --test backend/test/product-domain-event-contracts.test.js
```
