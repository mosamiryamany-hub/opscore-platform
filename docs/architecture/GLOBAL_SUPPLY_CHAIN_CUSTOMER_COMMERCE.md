# Global Supply Chain, Customer Portal and Marketplace

## Purpose

This vertical adds a sector-neutral supply and commerce capability to OpsCore. It is additive to the existing work-order and customer portal surfaces; it does not replace existing inventory, customer, billing or work-order APIs.

The model allows one organization to operate service delivery and product supply in the same tenant. Sector and category codes are organization data, not a hard-coded business type. Equipment, materials, spare parts, consumables, services and digital items share a common catalog contract.

## Capability map

### Warehouse and inventory operations

- Multiple warehouses per tenant, each with a sector code, country, timezone and address metadata.
- Optional warehouse bins with zones and capacities.
- Multi-sector item catalog with SKU uniqueness per tenant, unit, sale price, currency, reorder point, serial/lot tracking flags and publish state.
- Stock balances per item, warehouse and optional bin.
- Controlled adjustments that cannot reduce on-hand quantity below reserved quantity.
- Inter-warehouse transfers that atomically debit the source and credit the destination, with two linked stock movement rows and one transfer record.
- Append-only stock movement and transfer evidence. SQLite rejects update/delete through triggers; PostgreSQL runtime privileges are SELECT/INSERT only.

### Procurement and supplier management

- Tenant-scoped supplier registry with country, tax reference and supplier metadata.
- Supplier item offers with cost, currency, lead time and minimum order quantity.
- Purchase orders with line-level quantities, unit costs, approval and partial receipt tracking.
- Goods receipt records with warehouse/bin, lot and serial references.
- Goods receipt posts stock, updates PO line received quantities and writes a linked stock movement in the same idempotent operation.

### Customer portal and marketplace

- Existing one-time portal access is reused. Staff issue a customer-bound, single-use, expiring invitation; exchange creates an HttpOnly, SameSite=Strict portal cookie scoped to `/api/v1/portal`.
- Portal customers browse only published items in their tenant, create orders for their own customer record, view their own order lines, timeline and shipment tracking, and retain existing work-order, appointment, evidence and sign-off features.
- Supplier costs, supplier identifiers and internal item attributes are not returned by customer-facing catalog/order projections.
- Marketplace customer orders use published retail prices. Customer-submitted supplier selection is rejected. Currency mismatch is rejected rather than silently converted.
- Sales order progression is guarded: submitted → accepted → processing → ready_to_ship → shipped → delivered. Cancellation is only available before dispatch. Dispatch requires carrier and tracking number; delivery requires an in-transit shipment.
- Order event timeline is append-only. Shipment data is tenant-scoped and visible to the bound customer.

### Storefront checkout, customer account and identity

- Storefront checkout uses Stripe Elements and a tenant/invoice-scoped PaymentIntent. Settlement is recorded only from a signed Stripe webhook after the captured amount, provider intent amount, currency and invoice outstanding balance match exactly.
- Payment creation and webhook settlement are idempotent. Payment idempotency keys cannot be reused across invoices. Unsupported currency precision is rejected rather than silently rounded.
- Customer cancellation requests are governed by staff approval. Unpaid invoices can be voided and reservations released; paid invoices remain blocked from cancellation until a verified refund/credit-note workflow exists.
- Verified OIDC callbacks enforce state, nonce and PKCE. Unlinked identities are sent to owner review; this vertical does not auto-create users, memberships, roles or sessions.
- Customer portal adds customer-scoped support conversations, staff replies and status transitions, persistent notification preferences, and secure customer document upload/list/download with MIME and SHA-256 validation.
- WMS adds cycle-count snapshots, maker/checker approval, stale-snapshot protection, lot/serial-specific count lines, reservation-bound picking, package reconciliation and shipment gating.

## API surface

### Supply and procurement

| Method | Route | Purpose |
|---|---|---|
| GET/POST | `/api/v1/supply/warehouses` | List/create warehouses |
| GET/POST | `/api/v1/supply/bins` | List/create warehouse bins |
| GET/POST | `/api/v1/supply/items` | List/create catalog items |
| GET | `/api/v1/supply/stock` | Stock balance view |
| POST | `/api/v1/supply/stock/adjust` | Idempotent stock adjustment |
| POST | `/api/v1/supply/stock/transfer` | Idempotent two-sided warehouse transfer |
| GET/POST | `/api/v1/supply/suppliers` | Supplier registry |
| POST | `/api/v1/supply/supplier-offers` | Add supplier offer |
| GET/POST | `/api/v1/supply/purchase-orders` | List/create purchase orders |
| GET | `/api/v1/supply/purchase-orders/{id}` | Purchase order details |
| POST | `/api/v1/supply/purchase-orders/{id}/approve` | Owner/admin approval |
| POST | `/api/v1/supply/purchase-orders/{id}/receive` | Receive ordered quantities |

### Marketplace and customer portal

| Method | Route | Purpose |
|---|---|---|
| GET/POST | `/api/v1/marketplace/orders` | Staff order queue and order creation |
| GET | `/api/v1/marketplace/orders/{id}` | Staff order detail |
| POST | `/api/v1/marketplace/orders/{id}/transition` | Governed order status / dispatch transitions |
| POST | `/api/v1/portal/access` | Issue customer invitation (staff session) |
| GET | `/api/v1/portal/catalog` | Published tenant catalog (portal cookie) |
| GET/POST | `/api/v1/portal/orders` | Own orders and order submission |
| GET | `/api/v1/portal/orders/{id}` | Own order detail, timeline and shipment |

The source-derived API inventory and OpenAPI are generated by `backend/scripts/api-inventory.js` and `backend/scripts/sync-openapi-inventory.js`.

## Data and security design

- Every new persistent record contains `organization_id`.
- PostgreSQL migration `090_supply_chain_customer_marketplace.sql` enables and forces row-level security on all new tenant tables, with both permissive tenant isolation and restrictive tenant-boundary guard policies using `public.opscore_current_tenant()`.
- Public-role privileges are revoked. The runtime database role receives minimum privileges; stock movements, transfer records and order events are insert/read only.
- SQLite creates matching tables and append-only triggers for the immutable evidence tables.
- Server writes use the existing `Store.idempotentWrite` protocol and `Idempotency-Key` header where the operation is retryable.
- Every multi-table transfer, receipt, order submission and order transition is executed as a single idempotent transaction through the server route.
- Portal order queries bind the customer ID from the exchanged portal token. A customer cannot supply another customer ID to read or place orders for.

## Explicitly not claimed as complete

The Stripe payment integration code is present, but live card acceptance is not proven until the production Stripe keys and webhook secret are configured and a real signed settlement is accepted. OIDC code is present, but live provider login requires the OIDC/Keycloak client secrets and realm broker configuration; unlinked identity provisioning remains owner-gated. Refunds/credit notes, tax calculation, real carrier APIs/webhooks, FX conversion, cross-border customs, barcode/RFID capture, supplier tender/RFQ workflows, advanced forecasting, and automated replenishment policies are not yet implemented. Multi-currency remains separate currency-denominated catalog prices and orders; no exchange-rate conversion is performed. Tracking URLs are HTTPS links supplied by staff; carrier events are not polled automatically. Notification preferences persist, but email/SMS/WhatsApp delivery requires configured provider credentials.

PostgreSQL migration application and live PostgreSQL/RLS acceptance must pass in a non-production acceptance database before this branch can be considered production-ready. Creating the migration file is not proof that any production database has applied it.
