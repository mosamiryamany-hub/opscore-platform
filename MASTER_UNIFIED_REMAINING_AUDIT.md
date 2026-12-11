# Master unified remaining audit

- Generated: 2026-12-11
- Main HEAD at refresh: `7c53ceec0a82a2e293f9ec7c2a9098c619276058`
- Status: **NOT_CLOSED**
- Counts: CLOSED 148 · PARTIAL 29 · OPEN 0 · BLOCKED 65 (242)
- Items closed in this change: **4** — 47 (large data deadlocks), 48 (backup restore preserves RLS/ACL), 222 (GIS tests real PostGIS), 226 (tenant isolation adversarial suite)
- Evidence: digital-twin PostGIS acceptance job 149971791466, run 48781781664, commit `7c53ceec0a82a2e293f9ec7c2a9098c619276058`, service
  container `postgis/postgis:18-3.7`.

Counts are computed from the `status` field of every one of the 242 items. An earlier copy of this file
carried CLOSED 148 · PARTIAL 29 · OPEN 0 · BLOCKED 65, which contradicted the ledger; that is corrected.

The remaining 67 blocked items each record the exact condition that would unblock them.
`blockedDependencyRegister` in the ledger names the dependency, the existing implementation, the owner and
the next action per group.

Authoritative item rows: `docs/baseline/closure/UNIFIED_CLOSURE_LEDGER_242.json`.
