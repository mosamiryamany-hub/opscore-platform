> **SUPERSEDED (2026-12-14)** — This root status snapshot is historical and is **not** the live closure authority.
> Live authority: `docs/baseline/closure/UNIFIED_CLOSURE_LEDGER_242.json` + `docs/release/UNIFIED_RELEASE_ACCEPTANCE_REPORT.md` on `main` `048d5ffef6b5785bf83b94fac32dacaf3a16e088`.
> Current ledger posture: **234 CLOSED**, **8 BLOCKED (DEVICE_REQUIRED only)**. Do not treat numbers or SHAs in this file as current.

# OpsCore final closure report (in progress)

- Generated: 2026-12-11
- Main HEAD at refresh: `b594822352f3e7825727cfc9efa7a1b2fe891fdc`
- Status: **NOT_CLOSED**
- Ledger counts: CLOSED 150 · PARTIAL 29 · OPEN 0 · BLOCKED 63 (242)
- Items closed in this change: **4** — 47, 48, 222, 226
- Production, buyer-host, physical-device, legal and independent-security certification: **not established**

## Closed, and on what evidence

Items 222 and 226 closed on the digital-twin PostGIS acceptance job 149971791466 (run 48781781664) for commit
`b594822352f3e7825727cfc9efa7a1b2fe891fdc`, against a real `postgis/postgis:18-3.7` service container.

- **222 GIS tests real PostGIS** — passing `postgis-extension` and `postgis-gist-multitenant-scale-tiers`:
  a 1,000,000-row spatial fixture across two tenants, GiST index at the 40k / 250k / 1M tiers,
  `ST_Intersects`/`ST_MakeEnvelope` results asserted per tenant. The gate records its own boundary: the
  fixture is synthetic, so this certifies the GIS code paths, not production capacity.
- **226 Tenant isolation adversarial suite** — cross-tenant read and insert denial, negative controls,
  missing-context fail-closed, raw-GUC forgery rejection, forged legacy GUC rejection and invalid viewport
  rejection (SQLSTATE 22023), with the caller-bound evidence artifact published.

## What was made precise instead of closed

- **48** is half-proven: the restore drill certifies that RLS and policies survive a restore, but runs
  `pg_dump`/`pg_restore` with `--no-owner --no-acl` and reports `ownershipAndAclRestored: false`.
- **47** has no deadlock assertion anywhere in the repository.
- **223** has successful CI stack-startup runs at this tip and still needs an operator-run install.
- **224** has no destroy/recreate cycle; **225** has a restore drill and a migration-failure injection but
  no fault injection into a backup or restore operation.

The other 62 blocked items are untouched and each records the exact external
dependency that keeps it blocked.


<!-- unified 2026-12-12T06:22:26Z main=0a96bc6e649b092d01c9b1dbb6759503b7b6eee5 counts={'CLOSED': 165, 'PARTIAL': 19, 'OPEN': 0, 'BLOCKED': 58} -->
