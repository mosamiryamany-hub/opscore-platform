# Section 6 — GIS & Maps Evidence Reconciliation

Date: 2026-12-05
Repository: mosamiryamany-hub/opscore-platform
Base branch: main
Audited main SHA: 47eff6f527215f310386a3c1534647136b329efd
Scope: unified closure items 101–112 only.
Status: EVIDENCE RECONCILIATION — NOT A SECTION-CLOSURE CERTIFICATE.

## Safety and execution boundary

- This report is on an isolated audit branch. No direct write to main and no merge is authorized.
- The existing unified ledger on main was generated against an older main reference (blob 288061f633b7824e800bf405cd35b3a0806aa9a2); its Section 6 entries still say 101–112 OPEN/BLOCKED with no evidence. Do not treat those stale labels as a complete inventory of the current tree, and do not silently overwrite them.
- PR #667 and PR #689 are merged. Their work must be reused; no duplicate map implementation is proposed.
- PR #689 is an engineering attestation, not a substitute for item-level execution evidence or external legal/provider/device acceptance.

## Already implemented and merged — reuse, do not rebuild

1. PR #503, #505, #508, #509, #510: GIS/map implementation history; verify exact merged changes before relying on any individual feature claim.
2. PR #537: mobile/browser RTL-related work.
3. PR #549: antimeridian viewport correction.
4. PR #667: native Android MapLibre map and authorized GIS API integration; merge commit recorded in #689 as 104b97ca749558adcccccda7fe46d8deb3de6c06.
5. PR #689: GIS/Android engineering closure attestation, with explicit exclusions listed below.
6. Current main contains:
   - backend/sql/postgres/074_tenant_scoped_postgis_spatial_features.sql
   - backend/sql/postgres/075_signed_rls_spatial_viewport_query.sql
   - backend/scripts/twin-concurrency-postgis-gate.js
   - backend/scripts/twin-browser-acceptance.js
   - backend/src/map-tile-security.js and backend/test/map-tile-security.test.js
   - backend/web/dispatcher-map.js, dispatcher-map-geojson.mjs, dispatcher-map-viewport.mjs
   - backend/test/dispatcher-map-geojson.test.js
   - backend/test/dispatcher-map-viewport-bounds.test.js
   - .github/workflows/digital-twin-postgres-live.yml
   - docs/architecture/DIGITAL_TWIN_AND_GIS_EXPANSION_2026-11-27.md
7. Migration 075 derives tenant identity from verified signed context; its viewport function accepts no caller-supplied tenant ID, enforces bounded coordinates/row count, and combines tenant predicate, GiST bbox prefilter and ST_Intersects.
8. Browser code bounds viewport queries, handles antimeridian splitting, rejects stale viewport responses, and strips unapproved GeoJSON properties. Map tile origin helper accepts only a bare HTTPS origin.

## Current-main execution evidence

Commit-bound workflow run 47525944506 (vercel-deploy) completed with overall FAILURE because the CycloneDX SBOM verification failed. However its nested disposable PostgreSQL 18 acceptance job completed SUCCESS and reported SUCCESS for:
- signed tenant context through the real Node PostgreSQL worker;
- signed RLS purposes and rejection of raw-GUC forgery (step visible in run job);
- live tenant pool cleanup/RLS reuse/SECURITY DEFINER catalog tests;
- exact disposable PostgreSQL 18 signed-tenant 67-route evidence;
- isolated PostgreSQL tenant-isolation gate;
- tenant composite foreign-key integrity gate;
- Digital Twin concurrency, RLS, application adapter and PostGIS gates;
- real PostgreSQL HTTP and authenticated Dispatcher Map browser acceptance as opscore_runtime;
- upload of authenticated Dispatcher Map and PostGIS browser evidence;
- source-derived tenant route isolation matrix;
- validation/publication of caller-bound tenant and logical-restore evidence.

Run 47525944485 (OpsCore CI) completed SUCCESS. Its verify and self-hosted-compose-fresh-db-acceptance jobs succeeded; the digital-twin-postgres-18-postgis-acceptance job was SKIPPED, so that skipped job is not counted as a pass. CodeQL run 47525944499 completed SUCCESS. Self-hosted Docker acceptance run 47525944399 completed SUCCESS.

The overall Vercel run remains FAILURE due SBOM mismatch, and deploy was skipped. No deployment/production claim is made from these runs.

### Downloaded and inspected GIS artifact — run 47525944506
Artifact `opscore-dispatcher-map-authenticated-postgis-e2e` (artifact ID 15934224350) was downloaded and its JSON reports inspected, not merely inferred from the job conclusion.

`report.json` records `status: PASS`, `productionCertification: false`, no page errors, and:
- six responsive viewports: 320, 375, 430, 768, 1366 and 1920 px; all PASS;
- desktop and 375 px mobile Arabic RTL PASS;
- tenant A and tenant B each rendered only its own unique GIS feature ID; browser isolation PASS;
- forged `organizationId` request returned HTTP 403 with `FORBIDDEN_CROSS_TENANT_REQUEST`;
- viewport burst: 3 events collapsed to 1 request; out-of-order response protection PASS;
- signed viewport response matrix includes authorized 200 and denied 403 responses.

`gis-scale-benchmark.json` is bound to commit `47eff6f527215f310386a3c1534647136b329efd`, pipeline `47525944506`, PostgreSQL + PostGIS, application role `opscore_runtime`. It records 100 samples at each verified-persisted-row tier, with GiST index used:

| Verified rows | P50 | P95 | P99 | Max |
|---:|---:|---:|---:|---:|
| 40,000 | 65.296 ms | 71.041 ms | 73.199 ms | 76.023 ms |
| 250,000 | 98.932 ms | 104.634 ms | 108.322 ms | 111.593 ms |
| 1,000,000 | 98.243 ms | 102.584 ms | 108.001 ms | 108.255 ms |

These are measured CI acceptance results on a disposable environment and synthetic fixture, not a customer-host capacity guarantee or production SLO. They do, however, satisfy the ledger's explicit 40K/250K/1M measured GIS-environment gate at the CI acceptance level; keep production capacity qualification separate.

## Item-by-item reconciliation

| Item | Previous ledger | Current evidence found | Reconciliation disposition |
|---|---|---|---|
| 101 GIS permissions / signed viewport | OPEN | signed-context-only SQL function; real PostgreSQL signed-context and authenticated map browser acceptance; authorized/denied response matrix | CLOSURE CANDIDATE: run artifact proves signed viewport execution. Verify role/sector matrix semantics before ledger promotion |
| 102 Cross-tenant map denial | OPEN | artifact proves tenant A and B render distinct own feature IDs; forged organizationId returns 403; tenant route isolation gate PASS | CLOSURE CANDIDATE: direct map API/browser isolation evidence now present; preserve report and IDs as run-bound evidence |
| 103 PostGIS indexes / query plans | OPEN | actual `gis-scale-benchmark.json` includes EXPLAIN ANALYZE plans; GiST used at all three tiers; live function plan and GiST plan captured | CLOSURE CANDIDATE: measured plans available on disposable CI database; do not claim identical buyer-production plan |
| 104 40K/250K/1M spatial load | BLOCKED | verified persisted 40,000 / 250,000 / 1,000,000 rows; 100 samples per tier; GiST used | CI ACCEPTANCE PASS; production capacity qualification remains separate because fixture/runtime are synthetic/disposable |
| 105 P50/P95/P99 | BLOCKED | GIS-specific 100-sample viewport measurements at all tiers; 1M rows P50 98.243ms, P95 102.584ms, P99 108.001ms | CI ACCEPTANCE PASS; do not promote a production SLO without customer-like hardware/data and agreed thresholds |
| 106 GIS under concurrency | OPEN | workflow step `Run Digital Twin concurrency, RLS, application adapter and PostGIS gates` succeeded; two independent PostgreSQL sessions tested in gate | ENGINEERING EVIDENCE PRESENT; inspect exact concurrency assertions before final ledger promotion |
| 107 maps during external provider outage | OPEN | no deterministic provider-outage/fallback acceptance evidence identified | OPEN |
| 108 tiles/geocoding/routing decision | OPEN | architecture document defines standards and candidates; provider/budget/contracts remain buyer-selected | PARTIAL: no signed production provider decision/contract or outage contract |
| 109 MapLibre/PMTiles/Martin evaluation | OPEN | MapLibre GL JS and Android Native implemented; PMTiles/Martin remain candidates in architecture doc | PARTIAL: comparative PMTiles/Martin benchmark/decision absent |
| 110 attribution / licenses | OPEN | attribution control exists; PR #689 explicitly excludes commercial street-map license grant | PARTIAL/BLOCKED externally: source-specific attribution verification and commercial rights clearance required |
| 111 coordinate privacy / authorization | OPEN | signed tenant viewport; forged tenant override 403; browser isolation; GeoJSON property allowlist | PARTIAL: verify no-store/cache isolation, coordinate retention and audit behavior before full close |
| 112 GIS browsers / Arabic RTL | OPEN | actual Dispatcher Map report proves six widths and Arabic RTL desktop/mobile; no page errors; Android implementation merged | CI browser acceptance PASS; iOS/device model and offline basemap acceptance remain external |

## Explicit exclusions — remain open outside engineering closure

PR #689 explicitly does not claim:
- iOS native map build/device acceptance;
- field acceptance on every device model;
- offline basemap packs;
- commercial street-map license grant;
- production routing/geocoding provider contracts.

These must not be represented as closed by the GIS engineering attestation.

## Required next evidence before changing ledger statuses

1. Download and inspect the run 47525944506 artifacts for PostGIS scale/query-plan, signed tenant, cross-tenant map denial, Dispatcher Map browser, and tenant route matrix. Preserve exact artifact names, report contents, and commit/run provenance.
2. If artifacts do not prove direct foreign-map-feature denial, add a real two-tenant fixture assertion through the authenticated map API and prove tenant A cannot observe tenant B's feature IDs or coordinates.
3. Add or run a deterministic map-provider outage test: tile provider unavailable, application map remains usable, attribution remains visible, no secret leakage, and explicit degraded-state behavior.
4. Produce item-specific viewport latency samples and report P50/P95/P99 with dataset size, concurrency, hardware/runtime, warm/cold cache and commit provenance.
5. Separate synthetic 1M fixture evidence from representative deployment capacity. Do not claim 1M production capacity based on synthetic acceptance alone.
6. Record a sourced decision for MapLibre + tile delivery (PMTiles/Martin or selected alternative), geocoding, routing, provider terms, attribution and buyer-configurable endpoints.
7. Test cache headers and browser/service-worker behavior for tenant-specific coordinates; verify no cross-tenant cache reuse and auditable access.
8. Verify GIS-specific browser matrix, Arabic RTL, touch/keyboard/accessibility and Android device acceptance. Keep iOS and offline basemap acceptance as explicit external gates.

## Closure decision

Section 6 is NOT CLOSED as a 12/12 section at this point.
The inspected artifact materially upgrades the evidence: items 101–106 and 112 now have strong current-main CI acceptance evidence, including explicit cross-tenant map denial, real signed viewport execution, GiST query plans, 40K/250K/1M measured tiers, GIS P50/P95/P99, and GIS-specific RTL/responsive browser evidence. Item 106 remains a candidate pending precise review of the concurrency gate assertions. Items 104–105 pass the stated CI acceptance levels but must not be represented as production capacity/SLO certification. Items 107–110 and 111 retain the gaps described above. No ledger status is promoted by this report alone; the final item-level evidence review and ledger reconciliation must happen before section closure.

No main changes, PR merge, production deployment or legal license grant is authorized by this audit.
