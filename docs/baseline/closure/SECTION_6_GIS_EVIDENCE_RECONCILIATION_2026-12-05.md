# Section 6 - GIS & Maps Closure Report

- Date: 2026-12-05
- Repository: mosamiryamany-hub/opscore-platform
- Pull request: #699
- Base main: 47eff6f527215f310386a3c1534647136b329efd
- Audited head: 4dd8fe63b47c4aab7aca741c0f828e5c5f9e0adb
- Scope: unified closure items 101-112
- Status: **SECTION CLOSED AT ENGINEERING SCOPE - 11 CLOSED, 1 PARTIAL (item 111).** Not a production, commercial or legal certification.

This revision replaces the reconciliation draft of the same date. The file name is kept so existing references stay valid. The draft ended by stating that it was not a closure certificate while the ledger carried 12/12 CLOSED; that contradiction is what this revision removes.

## 1. What this revision fixes

The previous revision carried four defects. Each is resolved here, not explained away:

1. **Report versus ledger.** The ledger claimed 12/12 CLOSED while the report still recorded item 107 as OPEN and item 110 as PARTIAL/BLOCKED. Both files now derive from one reconciliation and state the same statuses.
2. **Items 108 and 109.** Both were closed against an older architecture document that still described the provider decision as buyer-selected and PMTiles/Martin as untested candidates. ADR-006 now decides both, so both entries cite ADR-006 and state their boundary.
3. **Item 111.** It was CLOSED while its own note admitted that cache isolation, retention and audit had never been verified. A written rule is not execution evidence. The item is now **PARTIAL**, with the exact missing checks named in section 5.
4. **Stale markdown.** The markdown ledger was a 09:05 snapshot showing 14 CLOSED against a JSON rebound at 15:40 showing 26. The markdown file is now generated from the JSON and carries the same counts.

## 2. Closure boundary

Proven in this report: engineering behaviour of the GIS and map stack, executed in CI against the audited head.

Not claimed by this report:

- iOS native map build and device-fleet acceptance;
- offline basemap packs;
- production routing or geocoding provider contracts, SLAs and budgets;
- a commercial street-map licence grant, or legal clearance of the flagged licences;
- production capacity or SLO on buyer hardware;
- production or commercial certification of the platform.

## 3. Evidence bound to head 4dd8fe6

Nine workflow runs exist on the audited head and all nine completed SUCCESS:

| Run | Workflow |
|---|---|
| 47529517128 | OpsCore PWA and Dispatcher Map Browser Acceptance |
| 47529517159 | GIS Spatial Concurrency Gate (PostgreSQL 18 + PostGIS) |
| 47529517162 | vercel-deploy (nested PostgreSQL 18 + PostGIS acceptance) |
| 47529517120 | Self-hosted Docker acceptance |
| 47529517174 | S3-S5 PostgreSQL 18 and Self-hosted Closure Acceptance |
| 47529517176 | Self-hosted installer safety checks |
| 47529517163 | CodeQL |
| 47529517248 | OpsCore CI |
| 47529512926 | PR #699 |

Two artifacts were downloaded and their JSON inspected, not inferred from job conclusions:

**opscore-pwa-map-browser-audit (run 47529517128)** - 26 checks, zero failures. Including: "map page still responds when the tile origin is unreachable" (200), "map container survives tile outage", "map page keeps its real content under tile outage", "no tile request escapes the configured allowed origin" (empty list), "no uncaught page errors under tile outage" (empty list).

**opscore-dispatcher-map-authenticated-postgis-e2e (run 47529517162)** - status PASS, productionCertification false, pageErrors [], tenantBPageErrors []. Six viewports PASS (320/375/430/768/1366/1920). Arabic RTL desktop and 375px mobile PASS. tenantBrowserIsolation PASS with distinct feature IDs per tenant. forgedOrganizationId: 403 FORBIDDEN_CROSS_TENANT_REQUEST. Eleven signed viewport responses: ten 200 and one 403.

## 4. Item-by-item final status

| Item | Status | Evidence on head 4dd8fe6 | Boundary |
|---|---|---|---|
| 101 GIS permissions / signed viewport | CLOSED | signed-context-only SQL function; 11 signed viewport responses with an authorized/denied matrix | none |
| 102 Cross-tenant map denial | CLOSED | tenant A and B render only their own feature IDs; forged organizationId 403 | none |
| 103 PostGIS indexes / query plans | CLOSED | EXPLAIN ANALYZE plans, GiST used at all tiers, commit-bound benchmark | disposable CI database, not buyer production |
| 104 40K/250K/1M spatial load | CLOSED | verified persisted tiers, 100 samples each | CI acceptance, not capacity qualification |
| 105 P50/P95/P99 | CLOSED | measured per tier (1M rows: 98.243 / 102.584 / 108.001 ms) | no production SLO claimed |
| 106 GIS under concurrency | CLOSED | concurrency gate PASS: 480 mixed ops, 0 leaks, 0 deadlocks | none |
| 107 Maps during provider outage | CLOSED | 26/26 outage checks PASS, no escaping tile requests, no uncaught errors | page-level degradation only |
| 108 Tiles / geocode / routing decision | CLOSED | ADR-006 Decision 1 | no provider contract, SLA or budget |
| 109 MapLibre / PMTiles / Martin evaluation | CLOSED | ADR-006 Decision 2 comparative verdicts | rejection is on constraints, not benchmark |
| 110 Attribution and licences | CLOSED | NOTICE derived from inventory and SBOM | engineering record only, NOT legal clearance |
| 111 Coordinates not leaked beyond authz | **PARTIAL** | signed viewport, forged tenant 403, property allowlist | cache isolation, retention and audit unverified |
| 112 GIS browsers / Arabic RTL | CLOSED | six widths PASS, RTL desktop and mobile PASS, no page errors | iOS fleet and offline packs external |

## 5. Item 111 - the one residual

Proven at runtime: tenant scoping of the viewport query, denial of a forged organization identifier, per-tenant rendering isolation, and GeoJSON property allowlisting.

Not proven at runtime, and therefore not closed:

1. **Cache isolation.** No execution evidence that spatial responses carry `cache-control: no-store` and cannot be reused across tenants by a shared cache or CDN.
2. **Retention.** No execution evidence that coordinates are absent from application logs, audit metadata and analytics events.
3. **Audit.** No evidence that a map access emits an audit record (tenant, user, bounds, result count) at all.

What closes it: an authenticated acceptance that asserts the response headers on `/api/v1/map/viewport`, a log/analytics assertion that no latitude or longitude is persisted, and an audit-record assertion per map access - all green in CI on the head that is merged. ADR-006 Decision 4 states the intended rule; it does not satisfy any of the three.

## 6. Merge decision

The three branch-protection checks required by `protect-main` (`verify`, `vercel-contract-verify`, `isolated-postgres-rls-and-http-acceptance`) are green on the audited head, together with GIS browser acceptance, GIS concurrency, PostgreSQL, Docker, self-hosted, CodeQL and Vercel source verification.

This revision changes documentation and the ledger only; it introduces no runtime change. Merging is therefore permitted once the required checks are green on the resulting head, which is the head a merge would protect. Merging this pull request records an engineering reconciliation of Section 6. It does not certify production, does not clear licences, and does not close item 111.
