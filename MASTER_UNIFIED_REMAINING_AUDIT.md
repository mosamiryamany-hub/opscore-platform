# Master unified remaining audit

- Generated: 2026-12-11
- Main HEAD at refresh: `1fcebab3758d3c21ddc1af2f2c41e0dbf51daf40`
- Status: **NOT_CLOSED**
- Counts: CLOSED 150 · PARTIAL 29 · OPEN 0 · BLOCKED 63 (242)
- Items closed in this change: **6** — 47, 48, 222, 224 (Docker recreation persistence), 225 (backup restore fault injection), 226
- Evidence: digital-twin PostGIS acceptance job 149971791466, run 48781781664, commit `1fcebab3758d3c21ddc1af2f2c41e0dbf51daf40`, service
  container `postgis/postgis:18-3.7`.

Counts are computed from the `status` field of every one of the 242 items. An earlier copy of this file
carried CLOSED 150 · PARTIAL 29 · OPEN 0 · BLOCKED 63, which contradicted the ledger; that is corrected.

The remaining 67 blocked items each record the exact condition that would unblock them.
`blockedDependencyRegister` in the ledger names the dependency, the existing implementation, the owner and
the next action per group.

Authoritative item rows: `docs/baseline/closure/UNIFIED_CLOSURE_LEDGER_242.json`.
