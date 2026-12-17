# WMS legacy work-order parts mapping schema — slice 2

Migration 097 (PostgreSQL) and SQLite schema version 38 add explicit mapping and
reference tables without touching the existing stock ledgers.

## New persisted records

- \`legacy_part_wms_item_mappings\`: tenant/sector-bound mapping from a legacy
  part to a WMS item. The WMS item must be \`spare_part\`, explicitly sector
  assigned, and match the legacy SKU and unit.
- \`legacy_location_wms_warehouse_mappings\`: explicit mapping from a legacy
  location to a sector, site, WMS warehouse and optional bin. The warehouse's
  own sector/site binding and bin parent are checked.
- \`work_order_part_wms_reservation_refs\`: idempotent tenant-scoped link from a
  legacy work-order part row to a WMS reservation. Trigger validation requires
  matching item, warehouse, bin, quantity and work-order reference.
- \`legacy_inventory_quarantine\`: durable, tenant-scoped record of unresolved
  mapping or reconciliation exceptions. It stores record identifiers and a
  detail digest, not copied stock/customer content.

## Safety and authorization

- Existing legacy parts, locations, inventory stock, inventory ledger and
  work-order part rows are not updated, backfilled or deleted.
- Every mapping is explicit and requires an actor and reason.
- Partial unique indexes prevent multiple active mappings.
- PostgreSQL tables use ENABLE + FORCE RLS with tenant-isolation and restrictive
  guard policies; runtime grants exclude DELETE.
- Mapping and reservation history cannot be deleted; revoke/status transitions
  preserve provenance.
- Multi-sector legacy parts are mapped independently per tenant and sector.
  The code never assumes that a tenant has only one sector.

## Remaining work

The schema is only the persistence layer. The authenticated admin mapping API,
WMS-backed legacy route adapter, inventory lifecycle conversion, report runner,
reconciliation evidence publication and full HTTP/PostgreSQL acceptance remain
to be completed before #1105 can close. Production cutover remains separately
approved.
