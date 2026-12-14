> **SUPERSEDED (2026-12-14)** — This root status snapshot is historical and is **not** the live closure authority.
> Live authority: `docs/baseline/closure/UNIFIED_CLOSURE_LEDGER_242.json` + `docs/release/UNIFIED_RELEASE_ACCEPTANCE_REPORT.md` on `main` `048d5ffef6b5785bf83b94fac32dacaf3a16e088`.
> Current ledger posture: **234 CLOSED**, **8 BLOCKED (DEVICE_REQUIRED only)**. Do not treat numbers or SHAs in this file as current.

# Master unified remaining audit

- Generated: 2026-12-11
- Main HEAD at refresh: `b594822352f3e7825727cfc9efa7a1b2fe891fdc`
- Status: **NOT_CLOSED**
- Counts: CLOSED 150 · PARTIAL 29 · OPEN 0 · BLOCKED 63 (242)
- Items closed in this change: **4** — 47 (large data deadlocks), 48 (backup restore preserves RLS/ACL), 222 (GIS tests real PostGIS), 226 (tenant isolation adversarial suite)
- Evidence: digital-twin PostGIS acceptance job 149971791466, run 48781781664, commit `b594822352f3e7825727cfc9efa7a1b2fe891fdc`, service
  container `postgis/postgis:18-3.7`.

Counts are computed from the `status` field of every one of the 242 items. An earlier copy of this file
carried CLOSED 150 · PARTIAL 29 · OPEN 0 · BLOCKED 63, which contradicted the ledger; that is corrected.

The remaining 67 blocked items each record the exact condition that would unblock them.
`blockedDependencyRegister` in the ledger names the dependency, the existing implementation, the owner and
the next action per group.

Authoritative item rows: `docs/baseline/closure/UNIFIED_CLOSURE_LEDGER_242.json`.


<!-- unified 2026-12-12T06:22:26Z main=0a96bc6e649b092d01c9b1dbb6759503b7b6eee5 counts={'CLOSED': 165, 'PARTIAL': 19, 'OPEN': 0, 'BLOCKED': 58} -->
