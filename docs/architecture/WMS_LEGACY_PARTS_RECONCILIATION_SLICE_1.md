# WMS legacy work-order parts reconciliation — slice 1

This slice adds a deterministic, read-only reconciliation planner for the legacy
work-order parts ledger and the WMS ledger.

## Safety boundary

- No database connection is opened and no row is written, updated, deleted,
  reserved, received, consumed, or backfilled.
- A mapping is accepted only when exactly one active mapping exists for the same
  organization.
- A location mapping must explicitly identify sector, site and warehouse.
- The WMS item must exist in the same organization and have item_type=spare_part.
- Missing, ambiguous, cross-tenant, incomplete or invalid mappings are
  quarantined. The planner never guesses from names, SKU, labels or legacy IDs.
- Physical ledger reconciliation excludes reservation-only entries and checks
  receipts, adjustments, transfers and consumption against on_hand.
- Mismatches are exceptions, never passes.

## Inputs and output

backend/src/legacy-inventory-reconciliation.js exports
buildLegacyInventoryReconciliation(input). It accepts pre-read collections from
an authorized isolated adapter and returns a deterministic report with
per-scope checksums, exception rows, quarantine rows and report SHA-256.
The result declares mode=read_only and writesPerformed=0.

## Tests

backend/test/legacy-inventory-reconciliation.test.js covers explicit mapping,
missing/ambiguous mappings, incomplete sector/site scope, cross-tenant mapping,
stock mismatch, physical-ledger mismatch and malformed input.

## Remaining integration before #1105 can close

1. Add append-only SQLite and PostgreSQL migrations for explicit legacy
   part/location mappings and work-order reservation references.
2. Implement an authenticated adapter that derives organization/member/
   sector/site from persisted principal and grants, never request-supplied scope.
3. Route legacy reads through WMS balances and receive/reserve/release/consume/
   return through WMS idempotent operations.
4. Preserve work-order linkage and actor/audit provenance; test retry,
   rollback, revocation and cross-tenant/site denial.
5. Run full HTTP and disposable PostgreSQL acceptance. Production cutover
   remains a separately approved release; legacy rows stay untouched until then.
