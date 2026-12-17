# Phase 2 — Persisted Sector/Site Authorization and Warehouse Enforcement

Status: **IMPLEMENTATION IN PROGRESS — NOT ACCEPTED / NOT CLOSED**

PR: https://github.com/mosamiryamany-hub/opscore-platform/pull/1104  
Issue: https://github.com/mosamiryamany-hub/opscore-platform/issues/1103

## Authorization model

- Tenant sector enablement is persisted in `organization_sector_assignments`.
- Tenant site-to-sector mapping is persisted in `organization_sector_site_assignments`.
- A membership receives explicit sector-wide (`site_id IS NULL`) or exact-site grants in `membership_sector_site_grants`.
- A sector-wide grant authorizes sector-scoped resources only; every site-scoped warehouse, bin, stock, movement, receipt or reservation operation still requires an exact active grant for that site. A sector-wide grant never implies access to all sites.
- Every `/api/v1/supply/*` request requires a session principal; API-key principals are rejected and the denial is recorded.
- A client-provided sector/site identifier may select a context, but cannot create a grant. Every authorization decision is re-evaluated from the authenticated session and persisted rows.
- API-key principals are not accepted by the sector/site authorization methods.
- Grant, revocation, assignment, mapping, allow, and denial operations emit authorization/audit evidence.

## Warehouse data binding

Schema 35 / PostgreSQL migration 095 adds:
- `sc_warehouses.site_id`
- `sc_items.sector_binding_status`
- `sc_suppliers.sector_code`
- `sc_purchase_orders.sector_code`

Legacy rows are not silently classified:
- Warehouses with NULL `site_id` are excluded from authorized warehouse reads and cannot be used for movements.
- Existing catalog items receive `sector_binding_status='unassigned'` and are excluded from WMS/catalog reads until mapped.
- Existing suppliers and purchase orders retain NULL `sector_code` and are excluded from sector-scoped procurement reads.
- Explicit admin mapping endpoints require an active tenant sector/site assignment, a reason, and an audit record.

## Current enforcement coverage

Rejected write transactions preserve denial evidence after rollback; administrators can inspect the tenant-scoped decision history. The Warehouse API and its Store operations now enforce persisted sector/site grants for warehouse creation and access, bins, stock balances, inventory ledger, reservations, adjustments, transfers, goods receipt, and reservation lifecycle operations. Catalog items, supplier offers, and purchase orders are sector-bound; cross-sector PO lines and warehouse/item mismatches fail closed.

Admin management and mapping endpoints:
- `GET /api/v1/admin/sectors/assignments`
- `GET /api/v1/admin/sectors/sites?sectorCode=...`
- `GET /api/v1/admin/sectors/grants?userId=...`
- `POST /api/v1/admin/sectors/assignments`
- `POST /api/v1/admin/sectors/assignments/:sectorCode/disable`
- `POST /api/v1/admin/sectors/sites/:sectorCode/:siteId/disable`
- `POST /api/v1/admin/sectors/sites`
- `GET /api/v1/admin/sectors/decisions` (tenant-scoped authorization decision history)
- `GET /api/v1/admin/sectors/unassigned-resources?type=warehouses|items|suppliers|purchase_orders&limit=100&offset=0` (legacy mapping inventory)
- `POST /api/v1/admin/sectors/grants`
- `POST /api/v1/admin/sectors/grants/:id/revoke`
- `POST /api/v1/admin/sectors/warehouses/:id/map`
- `POST /api/v1/admin/sectors/items/:id/map`
- `POST /api/v1/admin/sectors/suppliers/:id/map`
- `POST /api/v1/admin/sectors/purchase-orders/:id/map`

## Commerce and customer Portal sector boundary

- Staff Marketplace catalogue, order creation, order listing, order details, and order transitions must enforce the caller's persisted sector grants. A request filter cannot add a sector.
- Marketplace availability aggregates only stock in warehouses covered by the caller's exact active site grants and only where the warehouse sector matches the item sector.
- Customer Portal sector visibility is derived from explicit active sector-to-site assignments on sites owned by that customer. A customer with no active mapped site receives no sector catalogue and cannot place a commerce order.
- Portal catalogue availability is limited to active warehouses at those customer-owned sites and matching sector-site assignments. Portal order creation, order list, and order details must enforce the same customer sector scope.
- This customer mapping is not inferred from names, labels, legacy records, or a requested sector query parameter.

## Acceptance still required

1. Run focused SQLite tests and full OpsCore CI against the final PR head; record exact SHA and workflow/job IDs.
2. Apply PostgreSQL migrations 094/095 only to a disposable PostgreSQL 18 database; verify RLS, FORCE RLS, foreign keys, indexes, and runtime-role grants.
3. Add/execute full HTTP negative tests for tenant substitution, forged sector/site IDs in path/query/body/header, guessed resource IDs, cross-sector access, revoked grants, and denial audit evidence.
4. Complete the route-to-data lineage inventory for every WMS and internal fulfillment path; do not infer global coverage from this partial route set.
5. Establish a separately certified WMS audience/identity boundary and private network boundary. Shared backend/database runtime is not domain isolation.
6. Verify that sector-wide grants permit sector-level catalogue operations but never satisfy site-scoped WMS authorization; exact-site grants and revocation must take effect on the next request.
7. Do not run migrations on Production, update `main`, or deploy from this draft.

A successful build, static route scan, or SQLite-only test does not satisfy the PostgreSQL or end-to-end acceptance gates.
