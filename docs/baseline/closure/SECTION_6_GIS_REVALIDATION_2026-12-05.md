# Section 6 — GIS & Maps: current-main revalidation

**Repository:** `mosamiryamany-hub/opscore-platform`  
**Audited branch:** `main`  
**Exact audited HEAD:** `47eff6f527215f310386a3c1534647136b329efd`  
**Audit branch:** `audit/section-6-gis-revalidation-2026-12-05`  
**Date:** 2026-12-05  
**Scope:** unified ledger items 101–112 only.

## Executive decision

Section 6 is **not yet eligible for 12/12 CLOSED**. The old main ledger is stale: its `main` field is `594dd2a9db86372a9eb19324eedfe575e0224746`, while the current main tip is `47eff6f527215f310386a3c1534647136b329efd`. The old ledger lists Section 6 as 0 CLOSED / 10 OPEN / 2 BLOCKED; those statuses are not a reliable current-main assessment and must not be copied forward unchanged.

Main already contains substantial GIS engineering. Do not rebuild the existing MapLibre/PostGIS/Dispatcher Map work. This report records the code and test evidence found, the limits of that evidence, and the exact remaining acceptance gaps. No item is promoted to CLOSED in this interim report because the current exact-HEAD authenticated Dispatcher Map browser acceptance is still running.

## Already present on current main — reuse, do not duplicate

- PR #515 merged (2026-11-28, merge commit `32e815e3bab417faaca5763daa63bb72b7e490dd`): GIS + Digital Twin + CRM stack integration.
- PR #537 merged (2026-11-28, merge commit `bf16930dc0b195a451b06492bd215266bdc237cc`): Dispatcher Map mobile/RTL navigation layout checks.
- PR #549 merged (2026-11-29, merge commit `56b1cde3c75dd647353436db66aa44b071469dcd`): antimeridian viewport normalization.
- PR #667 merged (2026-12-05, merge commit `104b97ca749558adcccccda7fe46d8deb3de6c06`): mobile engineering changes. Its PR description is principally deep mobile/login experience; do not attribute all GIS implementation to this PR alone.
- PR #689 merged (2026-12-05, merge commit `4fa436f89406c04816bd1d615b4a73262f057e25`): GIS/Android engineering closure attestation. It explicitly does **not** claim iOS device acceptance, offline basemap packs, commercial map license grant, or production routing/geocoding provider contracts.
- Current main contains migrations `074_tenant_scoped_postgis_spatial_features.sql` and `075_signed_rls_spatial_viewport_query.sql`; Dispatcher Map HTML/JS/CSS; GeoJSON and viewport helpers; PostGIS concurrency/scale gate; browser acceptance script; and GIS engineering attestation.

## Item-by-item evidence assessment

| Item | Current assessment | Evidence and remaining proof |
|---|---|---|
| 101 — GIS permissions / signed viewport | PARTIAL pending exact-head E2E | API route requires read scope. Migration 075 reads tenant identity only from `verified_rls_context()`, accepts no tenant argument, restricts access mode, bounds viewport/limit, revokes direct runtime SELECT, and grants EXECUTE on the signed function. The exact-head authenticated map browser step is still running. |
| 102 — cross-tenant map denial | PARTIAL pending exact-head E2E | Migration 075 enforces `organization_id = verified_tenant_id`; PostGIS live tenant-isolation and signed-RLS jobs passed on this head. Need completed authenticated Dispatcher Map evidence/artifact before closing the map-specific item. |
| 103 — PostGIS indexes / query plans | PARTIAL | Migration 074 creates a GiST geometry index and tenant/entity indexes. The live synthetic scale gate runs EXPLAIN ANALYZE and asserts GiST use, but its fixture is not the production `spatial_features` table. Need exact production-table query-plan evidence with representative data. |
| 104 — 40K / 250K / 1M spatial load | PARTIAL | The live PostGIS gate successfully exercised 40,000 / 250,000 / 1,000,000 synthetic rows split across two tenants. Its own evidence explicitly says this is a disposable synthetic fixture, not proof of production GIS tenant-table capacity. |
| 105 — P50 / P95 / P99 | BLOCKED | A generic HTTP latency histogram contract test passed, but no GIS viewport-specific P50/P95/P99 measurements at the required data tiers were found. |
| 106 — GIS under concurrency | PARTIAL | Client code sequences viewport requests and discards stale responses; the PostGIS gate proves concurrent Digital Twin sequence uniqueness. Neither alone proves concurrent GIS viewport read throughput/latency under load. |
| 107 — maps during external provider outage | OPEN | No completed fault-injection evidence was found for tile-provider outage, geocoding outage, fallback behavior, cache expiry, or recovery. |
| 108 — tiles / geocoding / routing architecture decision | PARTIAL | MapLibre + PostGIS are selected; OpenFreeMap is the current style source. The architecture document describes OGC API Features/Tiles and routing/geocoding as target interfaces, but provider contracts and buyer-specific service decisions remain unproven. |
| 109 — MapLibre / PMTiles / Martin evaluation | PARTIAL | MapLibre is implemented. PMTiles is named as a candidate for static archives; a completed comparative evaluation/decision for PMTiles and Martin was not found. |
| 110 — attribution / licenses | PARTIAL | Dispatcher Map displays OpenStreetMap/OpenFreeMap attribution. PR #689 explicitly leaves commercial map license grant and legal review open; attribution text is not a resale/redistribution grant. |
| 111 — coordinate privacy / authorization | PARTIAL pending exact-head E2E | Signed tenant-scoped query and GeoJSON allow-list remove tenant IDs, email, and token-like properties from rendered features. Need completed end-to-end proof for cache headers, logs, exports, and unauthorized access paths. |
| 112 — GIS browsers / Arabic RTL | PARTIAL pending exact-head E2E | Dispatcher Map browser script covers responsive viewport checks and Arabic RTL toggle. Current authenticated PostgreSQL + Chromium map acceptance has not yet completed; static-only UI acceptance is not equivalent to authenticated map acceptance. |

## Exact-head CI evidence observed

Head: `47eff6f527215f310386a3c1534647136b329efd`

- OpsCore CI run [47525944485](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/47525944485): **SUCCESS**. The resolved Compose A1 boundary, foreign-role password assertion, SECURITY DEFINER audit, fresh stack, and app-through-Caddy acceptance all passed.
- CodeQL run [47525944499](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/47525944499): **SUCCESS**.
- Vercel run [47525944506](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/47525944506): still **IN_PROGRESS** at audit time. Its source-verification job failed at “Verify CycloneDX SBOM against current package manifests and lockfiles”; downstream release checks in that job were skipped. Its PostgreSQL 18 acceptance job had passed migrations, signed tenant context, live RLS/pool tests, 67-route evidence, logical restore drill, tenant composite-FK gate, and Digital Twin/PostGIS scale gate. The authenticated Dispatcher Map browser step was still **IN_PROGRESS**, with artifact upload and final evidence publication pending.
- Self-hosted Docker acceptance run [47525944399](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/47525944399): **IN_PROGRESS** at audit time.
- The PostGIS scale gate is a real disposable PostgreSQL 18/PostGIS run, but its generated data are synthetic and its own output disclaims production capacity certification.

## Required next actions before Section 6 can close

1. Wait for run 47525944506 to finish; inspect the authenticated Dispatcher Map step, uploaded artifacts, and caller-bound evidence—not just the parent workflow state.
2. Reconcile the browser result against items 101, 102, 111, and 112; only promote items whose exact-head evidence directly proves the criterion.
3. Add a production-shaped `spatial_features` benchmark with representative tenant distribution and persisted EXPLAIN ANALYZE plans; record P50/P95/P99 for the GIS viewport endpoint at 40K/250K/1M rows and defined concurrency.
4. Run explicit tile-provider outage and recovery tests; document fallback/cache semantics.
5. Record the buyer-selectable tile/geocoding/routing architecture decision, including PMTiles/Martin evaluation and operational ownership.
6. Complete legal verification of OpenFreeMap/OSM data, attribution, redistribution, hosting, offline caching, and commercial resale rights. Keep legal clearance separate from engineering PASS.
7. Re-run the relevant tests on the exact resulting branch head and attach run IDs/artifacts to each item.

## Ledger and governance

- The canonical main JSON ledger was not edited because it is bound to stale SHA `594dd2a9db86372a9eb19324eedfe575e0224746` and a section-only update must not falsely imply that all 242 items were revalidated against the new main tip.
- No Section 6 item is promoted to CLOSED in this interim report.
- This audit is documentation-only on an isolated branch. No direct main write, no merge, and no production mutation.
- The PR is intentionally Draft pending completion of the authenticated map acceptance and item-level evidence review.
