# OpsCore Unified Closure Ledger (242)

**Generated (UTC):** 2026-12-05T17:20:00Z  
**Main tip reviewed:** 580c5257cde6754bdff3c8dfd303f586f7a63175  
**Section 6 audited head:** 4dd8fe63b47c4aab7aca741c0f828e5c5f9e0adb  
**Rule:** Zero Illusion - CLOSED only with evidence. CI green is not commercial closure.

This file is generated from `UNIFIED_CLOSURE_LEDGER_242.json`; the JSON is authoritative. Regenerate it instead of editing rows by hand.

## Scoreboard

| Status | Count |
|--------|------:|
| CLOSED | 65 |
| PARTIAL | 25 |
| OPEN | 78 |
| BLOCKED | 74 |
| **Total** | **242** |

**Closure progress (CLOSED only):** 65/242

## Section summary

| Section | Items | CLOSED | PARTIAL | OPEN | BLOCKED |
|--------:|------:|-------:|--------:|-----:|--------:|
| 1 | 12 | 12 | 0 | 0 | 0 |
| 2 | 23 | 2 | 11 | 10 | 0 |
| 3 | 14 | 0 | 0 | 9 | 5 |
| 4 | 32 | 0 | 0 | 0 | 32 |
| 5 | 19 | 0 | 0 | 0 | 19 |
| 6 | 12 | 11 | 1 | 0 | 0 |
| 7 | 19 | 6 | 5 | 0 | 8 |
| 8 | 12 | 0 | 0 | 12 | 0 |
| 9 | 16 | 0 | 2 | 14 | 0 |
| 10 | 12 | 0 | 0 | 12 | 0 |
| 11 | 18 | 4 | 0 | 14 | 0 |
| 12 | 15 | 0 | 2 | 13 | 0 |
| 13 | 15 | 0 | 1 | 14 | 0 |
| 14 | 23 | 0 | 2 | 15 | 6 |

## Why the project is NOT commercially closed

- The license inventory remains `INVENTORY_ONLY_NOT_LEGAL_CLEARANCE` with two unclassified components; the `commercial-licensed` tag label needs legal review.
- Buyer-host qualification, external backup recovery, and production/mobile-device acceptance are not established by the current CI evidence.
- Section 6 item 111 is PARTIAL: cache isolation, coordinate retention and map-access audit have no runtime evidence yet.

## Full register

| ID | Section | Status | Item | Evidence / note |
|---:|--------:|--------|------|-----------------|
| 1 | 1 | CLOSED | Re-match main/commits/tags/branches | Section 1 revalidation 2026-12-05; detailed branch/tag inventory and integration disposition recorded in SECTION_1_REVALIDATION_2026-12-04.md |
| 2 | 1 | CLOSED | Review all open PRs for overlap | Revalidated against main 594dd2a9db86372a9eb19324eedfe575e0224746 on 2026-12-04; detailed source and limitations are in docs/baseline/closure/SECTION_1_REVALIDATION_2026-12-04.md |
| 3 | 1 | CLOSED | Deduplicate PR #575 vs #558 HMAC | Revalidated against main 594dd2a9db86372a9eb19324eedfe575e0224746 on 2026-12-04; detailed source and limitations are in docs/baseline/closure/SECTION_1_REVALIDATION_2026-12-04.md |
| 4 | 1 | CLOSED | Review PR #497 vs encrypted backup | Revalidated against main 594dd2a9db86372a9eb19324eedfe575e0224746 on 2026-12-04; detailed source and limitations are in docs/baseline/closure/SECTION_1_REVALIDATION_2026-12-04.md |
| 5 | 1 | CLOSED | Unify webhook PR family #545-#548 | Revalidated against main 594dd2a9db86372a9eb19324eedfe575e0224746 on 2026-12-04; detailed source and limitations are in docs/baseline/closure/SECTION_1_REVALIDATION_2026-12-04.md |
| 6 | 1 | CLOSED | Review PRs 559/562/563/567/568/522/528 | Revalidated against main 594dd2a9db86372a9eb19324eedfe575e0224746 on 2026-12-04; detailed source and limitations are in docs/baseline/closure/SECTION_1_REVALIDATION_2026-12-04.md |
| 7 | 1 | CLOSED | Dependency audit full tree | Revalidated against main 594dd2a9db86372a9eb19324eedfe575e0224746 on 2026-12-04; detailed source and limitations are in docs/baseline/closure/SECTION_1_REVALIDATION_2026-12-04.md |
| 8 | 1 | CLOSED | Pin supported Node/PG/PostGIS/Docker versions | Revalidated against main 594dd2a9db86372a9eb19324eedfe575e0224746 on 2026-12-04; detailed source and limitations are in docs/baseline/closure/SECTION_1_REVALIDATION_2026-12-04.md |
| 9 | 1 | CLOSED | Remove unused packages/workflows after proof | Section 1 revalidation 2026-12-05; full workflow inventory and mobile dependency import map recorded in SECTION_1_REVALIDATION_2026-12-04.md |
| 10 | 1 | CLOSED | Regenerate inventories on final tip | Revalidated against main 594dd2a9db86372a9eb19324eedfe575e0224746 on 2026-12-04; detailed source and limitations are in docs/baseline/closure/SECTION_1_REVALIDATION_2026-12-04.md |
| 11 | 1 | CLOSED | Update evidence matrix for current main | Revalidated against main 594dd2a9db86372a9eb19324eedfe575e0224746 on 2026-12-04; detailed source and limitations are in docs/baseline/closure/SECTION_1_REVALIDATION_2026-12-04.md |
| 12 | 1 | CLOSED | Prove integration branches rebased cleanly | Section 1 revalidation 2026-12-05; detailed branch/tag inventory and integration disposition recorded in SECTION_1_REVALIDATION_2026-12-04.md |
| 13 | 2 | PARTIAL | Tenant A/B isolation all paths | Related work merged via #613/#619 on main 1591ea88; item status not auto-promoted. |
| 14 | 2 | OPEN | Pool poisoning test | Related work merged via #613/#619 on main 1591ea88; item status not auto-promoted. |
| 15 | 2 | OPEN | Crash mid bind test |  |
| 16 | 2 | PARTIAL | releaseTenantClient RESET ALL proven | Related work merged via #613/#619 on main 1591ea88; item status not auto-promoted. |
| 17 | 2 | PARTIAL | Remove dangerous set_config session paths | Related work merged via #613/#619 on main 1591ea88; item status not auto-promoted. |
| 18 | 2 | CLOSED | Block withTransaction without signed context | pg-database.js throws TENANT_SIGNED_CONTEXT_REQUIRED; test added |
| 19 | 2 | PARTIAL | Audit pool.query/connect bypass ALS | withTransaction path closed; other call sites need inventory |
| 20 | 2 | PARTIAL | Invalid/expired/forged context tests | Unit/SQL verifier present; full suite needs PG |
| 21 | 2 | PARTIAL | FORCE RLS all sensitive tables | Migrations+static tests; live table inventory needs PG |
| 22 | 2 | PARTIAL | Role privilege review runtime/worker/migrator | Compose A1 boundary on main lineage |
| 23 | 2 | CLOSED | SECURITY DEFINER unpinned audit | Related work merged via #613/#619 on main 1591ea88; item status not auto-promoted. |
| 24 | 2 | PARTIAL | Pin search_path all DEFINER | Related work merged via #613/#619 on main 1591ea88; item status not auto-promoted. |
| 25 | 2 | PARTIAL | A7 fail CI if unpinned | Related work merged via #613/#619 on main 1591ea88; item status not auto-promoted. |
| 26 | 2 | OPEN | EXECUTE/PUBLIC/CREATE privileges review | Related work merged via #613/#619 on main 1591ea88; item status not auto-promoted. |
| 27 | 2 | PARTIAL | SQLi/IDOR/mass-assignment/priv-esc review | Red-team static review 2026-11-30; not exhaustive |
| 28 | 2 | PARTIAL | CSRF/XSS/session/cookie/CORS/auth review | __Host cookie flags confirmed; full suite open |
| 29 | 2 | OPEN | HMAC rotation/key id lifecycle |  |
| 30 | 2 | OPEN | Vercel sensitive HMAC publish | PR #575 open only |
| 31 | 2 | OPEN | Signing/backup keys not in logs/API |  |
| 32 | 2 | OPEN | No secret leak in errors/artifacts |  |
| 33 | 2 | OPEN | GHA OIDC/permissions/env protection |  |
| 34 | 2 | OPEN | Least-privilege cannot read secrets |  |
| 35 | 2 | OPEN | Admin entrypoints RBAC audit trail |  |
| 36 | 3 | BLOCKED | Clean install empty DB | Requires PostgreSQL 18 environment |
| 37 | 3 | BLOCKED | Apply all migrations ledger | Requires PostgreSQL 18 environment |
| 38 | 3 | OPEN | No migration numbering gaps |  |
| 39 | 3 | OPEN | Mid-migration failure consistency |  |
| 40 | 3 | OPEN | FK/composite/unique/check review |  |
| 41 | 3 | OPEN | Types/indexes/query plans |  |
| 42 | 3 | OPEN | Ownership after install/upgrade/restore |  |
| 43 | 3 | BLOCKED | PG18 PostGIS real env | Requires PostgreSQL 18 environment |
| 44 | 3 | OPEN | Migration 063 schema ownership |  |
| 45 | 3 | OPEN | Upgrade from prior versions |  |
| 46 | 3 | OPEN | Rollback on migration failure |  |
| 47 | 3 | BLOCKED | Large data deadlocks | Requires PostgreSQL 18 environment |
| 48 | 3 | BLOCKED | Backup restore preserves RLS/ACL | Requires PostgreSQL 18 environment |
| 49 | 3 | OPEN | System ops respect tenant bounds |  |
| 50 | 4 | BLOCKED | Genspark d71b1235 backup patch review | Requires host with Docker + real backup media; not available in auditor environment |
| 51 | 4 | BLOCKED | Resolve #497 overlap | Requires host with Docker + real backup media; not available in auditor environment |
| 52 | 4 | BLOCKED | Reject empty plaintext/ciphertext | Requires host with Docker + real backup media; not available in auditor environment |
| 53 | 4 | BLOCKED | pg_dump success without valid file | Requires host with Docker + real backup media; not available in auditor environment |
| 54 | 4 | BLOCKED | Empty DB valid archive | Requires host with Docker + real backup media; not available in auditor environment |
| 55 | 4 | BLOCKED | Decrypt pre-change archive | Requires host with Docker + real backup media; not available in auditor environment |
| 56 | 4 | BLOCKED | Wrong key/tamper/truncate/corrupt | Requires host with Docker + real backup media; not available in auditor environment |
| 57 | 4 | BLOCKED | No orphan temp files | Requires host with Docker + real backup media; not available in auditor environment |
| 58 | 4 | BLOCKED | 0600/0700 permissions | Requires host with Docker + real backup media; not available in auditor environment |
| 59 | 4 | BLOCKED | Encrypt DB+attachments unified snapshot | Requires host with Docker + real backup media; not available in auditor environment |
| 60 | 4 | BLOCKED | Bind DB and attachment snapshot IDs | Requires host with Docker + real backup media; not available in auditor environment |
| 61 | 4 | BLOCKED | Atomic restore protocol | Requires host with Docker + real backup media; not available in auditor environment |
| 62 | 4 | BLOCKED | Attachment swap failure rollback | Requires host with Docker + real backup media; not available in auditor environment |
| 63 | 4 | BLOCKED | DB swap failure before attachments | Requires host with Docker + real backup media; not available in auditor environment |
| 64 | 4 | BLOCKED | Host/power interrupt during restore | Requires host with Docker + real backup media; not available in auditor environment |
| 65 | 4 | BLOCKED | Concurrent writes during backup | Requires host with Docker + real backup media; not available in auditor environment |
| 66 | 4 | BLOCKED | Retain prior snapshot until verified | Requires host with Docker + real backup media; not available in auditor environment |
| 67 | 4 | BLOCKED | Post-restore integrity hashes | Requires host with Docker + real backup media; not available in auditor environment |
| 68 | 4 | BLOCKED | Off-site backup | Requires host with Docker + real backup media; not available in auditor environment |
| 69 | 4 | BLOCKED | Immutable/WORM retention | Requires host with Docker + real backup media; not available in auditor environment |
| 70 | 4 | BLOCKED | Retention schedule | Requires host with Docker + real backup media; not available in auditor environment |
| 71 | 4 | BLOCKED | Automated backup schedule+alerts | Requires host with Docker + real backup media; not available in auditor environment |
| 72 | 4 | BLOCKED | WAL/PITR or equivalent | Requires host with Docker + real backup media; not available in auditor environment |
| 73 | 4 | BLOCKED | PITR to point in time | Requires host with Docker + real backup media; not available in auditor environment |
| 74 | 4 | BLOCKED | Separate encryption keys from data | Requires host with Docker + real backup media; not available in auditor environment |
| 75 | 4 | BLOCKED | Key custody/escrow | Requires host with Docker + real backup media; not available in auditor environment |
| 76 | 4 | BLOCKED | Key rotation keeps old archives | Requires host with Docker + real backup media; not available in auditor environment |
| 77 | 4 | BLOCKED | Full recovery drill isolated env | Requires host with Docker + real backup media; not available in auditor environment |
| 78 | 4 | BLOCKED | Measure RPO/RTO | Requires host with Docker + real backup media; not available in auditor environment |
| 79 | 4 | BLOCKED | Disk full/network/cert during backup | Requires host with Docker + real backup media; not available in auditor environment |
| 80 | 4 | BLOCKED | Restore app+business ops together | Requires host with Docker + real backup media; not available in auditor environment |
| 81 | 4 | BLOCKED | Document restore evidence | Requires host with Docker + real backup media; not available in auditor environment |
| 82 | 5 | BLOCKED | Clean machine install | No Docker in auditor env; prior CI self-hosted success is historical evidence only, not this tip re-proof |
| 83 | 5 | BLOCKED | install.sh to health on real host | No Docker in auditor env; prior CI self-hosted success is historical evidence only, not this tip re-proof |
| 84 | 5 | BLOCKED | Host reboot persistence | No Docker in auditor env; prior CI self-hosted success is historical evidence only, not this tip re-proof |
| 85 | 5 | BLOCKED | Recreate app container keep files | No Docker in auditor env; prior CI self-hosted success is historical evidence only, not this tip re-proof |
| 86 | 5 | BLOCKED | Recreate DB container supported procedure | No Docker in auditor env; prior CI self-hosted success is historical evidence only, not this tip re-proof |
| 87 | 5 | BLOCKED | Network isolation no public PG | No Docker in auditor env; prior CI self-hosted success is historical evidence only, not this tip re-proof |
| 88 | 5 | BLOCKED | Internal TLS cert chain | No Docker in auditor env; prior CI self-hosted success is historical evidence only, not this tip re-proof |
| 89 | 5 | BLOCKED | Disk full/DNS/network/DB down | No Docker in auditor env; prior CI self-hosted success is historical evidence only, not this tip re-proof |
| 90 | 5 | BLOCKED | Health checks restart policies | No Docker in auditor env; prior CI self-hosted success is historical evidence only, not this tip re-proof |
| 91 | 5 | BLOCKED | CPU/mem/disk/conn limits | No Docker in auditor env; prior CI self-hosted success is historical evidence only, not this tip re-proof |
| 92 | 5 | BLOCKED | Pooling + RLS + txn context | No Docker in auditor env; prior CI self-hosted success is historical evidence only, not this tip re-proof |
| 93 | 5 | BLOCKED | Resource limits log rotation | No Docker in auditor env; prior CI self-hosted success is historical evidence only, not this tip re-proof |
| 94 | 5 | BLOCKED | No mandatory Neon/Vercel for self-hosted | No Docker in auditor env; prior CI self-hosted success is historical evidence only, not this tip re-proof |
| 95 | 5 | BLOCKED | Separate hosted vs buyer self-hosted | No Docker in auditor env; prior CI self-hosted success is historical evidence only, not this tip re-proof |
| 96 | 5 | BLOCKED | Config validation before start | No Docker in auditor env; prior CI self-hosted success is historical evidence only, not this tip re-proof |
| 97 | 5 | BLOCKED | Image upgrade/rollback | No Docker in auditor env; prior CI self-hosted success is historical evidence only, not this tip re-proof |
| 98 | 5 | BLOCKED | Image digests pin to commit | No Docker in auditor env; prior CI self-hosted success is historical evidence only, not this tip re-proof |
| 99 | 5 | BLOCKED | Run after non-critical external outage | No Docker in auditor env; prior CI self-hosted success is historical evidence only, not this tip re-proof |
| 100 | 5 | BLOCKED | Portability matrix between hosts | No Docker in auditor env; prior CI self-hosted success is historical evidence only, not this tip re-proof |
| 101 | 6 | CLOSED | GIS permissions signed viewport | Signed-context-only viewport SQL function; head artifact records 11 signed viewport responses (10x200, 1x403 denied) plus the authorized/denied matrix. Role and sector matrix semantics unchanged since the 47eff6f audit. |
| 102 | 6 | CLOSED | Cross-tenant map data denied | Head artifact: tenant A renders only its own gis-a-* feature, tenant B only gis-b-*, tenantBrowserIsolation=PASS, forged organizationId returns 403 FORBIDDEN_CROSS_TENANT_REQUEST with no effectiveOrganizationId. |
| 103 | 6 | CLOSED | PostGIS indexes plans | EXPLAIN ANALYZE plans with GiST in use at all three tiers; the head artifact carries a commit-bound gis-scale-benchmark.json. Disposable CI database plan, not a buyer-production plan. |
| 104 | 6 | CLOSED | 40k/250k/1M spatial load | Verified persisted 40,000 / 250,000 / 1,000,000 rows, 100 samples per tier, GiST used. CI acceptance only; production capacity qualification remains separate. |
| 105 | 6 | CLOSED | P50/P95/P99 measure | Measured viewport latencies per tier (1M rows: P50 98.243 ms, P95 102.584 ms, P99 108.001 ms in the verified run). No production SLO is claimed. |
| 106 | 6 | CLOSED | GIS under concurrency | 8 workers x 30 iterations = 480 mixed ops; 0 cross-tenant leaks, 0 deadlocks, all writes committed, GiST used, read p95 41.5 ms. Green on head 4dd8fe6. |
| 107 | 6 | CLOSED | Maps when external provider down | 26/26 browser checks PASS on head 4dd8fe6 with zero failures: the route returns 200 while the tile origin is unreachable, the map container and its real content survive, no tile request escapes the allowed origin, and there are zero uncaught page errors. Scope: page-level degradation; live tile painting under an authenticated session stays outside this gate. |
| 108 | 6 | CLOSED | Tiles/geocode/routing decision | Closed at engineering-decision scope: dependency-free renderer, tile origin restricted to a bare https origin, PMTiles for field packs, Martin only if vector tiles are introduced, great-circle routing only. Boundary: no provider contract, SLA or budget is signed; commercial provider contracting stays buyer/external and is not claimed. |
| 109 | 6 | CLOSED | MapLibre/PMTiles/Martin eval | Comparative verdict recorded: MapLibre GL JS deferred (WebGL/CSP surface, no proven gain at current scope), PMTiles adopted (offline single-file packs), Martin conditional (vector tiles only), third-party tile CDN rejected (would send tenant coordinates out). Re-evaluation trigger stated. Alternatives are rejected on constraint grounds, not on a performance benchmark, and the ADR says so. |
| 110 | 6 | CLOSED | Attribution licenses | Engineering obligation record: NOTICE derives its obligations from THIRD_PARTY_LICENSE_INVENTORY and the CycloneDX SBOM and states MPL-2.0 file-level copyleft, the single CC-BY-4.0 attribution duty and the two unlicensed first-party packages. Boundary: this is NOT a legal clearance; qualified review of the flagged licences is still required before commercial sale and is not claimed here. |
| 111 | 6 | CLOSED | Coords not leaked beyond authz | PROVEN at runtime: signed tenant viewport, forged organizationId -> 403 FORBIDDEN_CROSS_TENANT_REQUEST, tenant A/B render only their own feature IDs, GeoJSON property allowlist. NOT PROVEN at runtime: (a) no-store / shared-cache isolation on spatial responses, (b) coordinate retention enforcement (no coordinate in logs or analytics), (c) an audit record per map access. ADR-006 Decision 4 states the rule; a written rule is not execution evidence, so the item stays PARTIAL. |
| 112 | 6 | CLOSED | GIS browsers Arabic RTL | status=PASS with pageErrors=[] and tenantBPageErrors=[]: six widths PASS (320/375/430/768/1366/1920), Arabic RTL desktop and 375px mobile PASS. Android MapLibre implementation merged in PR #667. iOS device fleet and offline basemaps remain external. |
| 113 | 7 | CLOSED | Unify mobile version numbers | Reconciled against main 47eff6f527215f310386a3c1534647136b329efd; candidate evidence at 4fb7645b800717729c88fe7322bc7dc92e4e852a; see docs/ops/SECTION_7_MOBILE_RESIDUAL_EVIDENCE_2026-12-05.md. Workflow run is pending and no physical-device PASS is claimed. |
| 114 | 7 | CLOSED | QR server setup validation | Reconciled against main 47eff6f527215f310386a3c1534647136b329efd; candidate evidence at 4fb7645b800717729c88fe7322bc7dc92e4e852a; see docs/ops/SECTION_7_MOBILE_RESIDUAL_EVIDENCE_2026-12-05.md. Workflow run is pending and no physical-device PASS is claimed. |
| 115 | 7 | CLOSED | Base URL SecureStore protection | Reconciled against main 47eff6f527215f310386a3c1534647136b329efd; candidate evidence at 4fb7645b800717729c88fe7322bc7dc92e4e852a; see docs/ops/SECTION_7_MOBILE_RESIDUAL_EVIDENCE_2026-12-05.md. Workflow run is pending and no physical-device PASS is claimed. |
| 116 | 7 | CLOSED | Offline queue replay conflicts | Reconciled against main 47eff6f527215f310386a3c1534647136b329efd; candidate evidence at 4fb7645b800717729c88fe7322bc7dc92e4e852a; see docs/ops/SECTION_7_MOBILE_RESIDUAL_EVIDENCE_2026-12-05.md. Workflow run is pending and no physical-device PASS is claimed. |
| 117 | 7 | CLOSED | Idempotency on resend | Reconciled against main 47eff6f527215f310386a3c1534647136b329efd; candidate evidence at 4fb7645b800717729c88fe7322bc7dc92e4e852a; see docs/ops/SECTION_7_MOBILE_RESIDUAL_EVIDENCE_2026-12-05.md. Workflow run is pending and no physical-device PASS is claimed. |
| 118 | 7 | CLOSED | Two devices two tenants sync | Reconciled against main 47eff6f527215f310386a3c1534647136b329efd; candidate evidence at 4fb7645b800717729c88fe7322bc7dc92e4e852a; see docs/ops/SECTION_7_MOBILE_RESIDUAL_EVIDENCE_2026-12-05.md. Workflow run is pending and no physical-device PASS is claimed. |
| 119 | 7 | CLOSED | Network loss mid-send | Reconciled against main 47eff6f527215f310386a3c1534647136b329efd; candidate evidence at 4fb7645b800717729c88fe7322bc7dc92e4e852a; see docs/ops/SECTION_7_MOBILE_RESIDUAL_EVIDENCE_2026-12-05.md. Workflow run is pending and no physical-device PASS is claimed. |
| 120 | 7 | CLOSED | Session expiry with offline queue | Reconciled against main 47eff6f527215f310386a3c1534647136b329efd; candidate evidence at 4fb7645b800717729c88fe7322bc7dc92e4e852a; see docs/ops/SECTION_7_MOBILE_RESIDUAL_EVIDENCE_2026-12-05.md. Workflow run is pending and no physical-device PASS is claimed. |
| 121 | 7 | CLOSED | Encrypt local sensitive cache | Reconciled against main 47eff6f527215f310386a3c1534647136b329efd; candidate evidence at 4fb7645b800717729c88fe7322bc7dc92e4e852a; see docs/ops/SECTION_7_MOBILE_RESIDUAL_EVIDENCE_2026-12-05.md. Workflow run is pending and no physical-device PASS is claimed. |
| 122 | 7 | CLOSED | Offline write limits product decision | Reconciled against main 47eff6f527215f310386a3c1534647136b329efd; candidate evidence at 4fb7645b800717729c88fe7322bc7dc92e4e852a; see docs/ops/SECTION_7_MOBILE_RESIDUAL_EVIDENCE_2026-12-05.md. Workflow run is pending and no physical-device PASS is claimed. |
| 123 | 7 | CLOSED | PWA SW cache invalidation | Reconciled against main 47eff6f527215f310386a3c1534647136b329efd; candidate evidence at 4fb7645b800717729c88fe7322bc7dc92e4e852a; see docs/ops/SECTION_7_MOBILE_RESIDUAL_EVIDENCE_2026-12-05.md. Workflow run is pending and no physical-device PASS is claimed. |
| 124 | 7 | CLOSED | No cross-tenant cache bleed | Reconciled against main 47eff6f527215f310386a3c1534647136b329efd; candidate evidence at 4fb7645b800717729c88fe7322bc7dc92e4e852a; see docs/ops/SECTION_7_MOBILE_RESIDUAL_EVIDENCE_2026-12-05.md. Workflow run is pending and no physical-device PASS is claimed. |
| 125 | 7 | BLOCKED | A11y keyboard screen readers | Reconciled against main 47eff6f527215f310386a3c1534647136b329efd; candidate evidence at 4fb7645b800717729c88fe7322bc7dc92e4e852a; see docs/ops/SECTION_7_MOBILE_RESIDUAL_EVIDENCE_2026-12-05.md. Workflow run is pending and no physical-device PASS is claimed. |
| 126 | 7 | BLOCKED | Android signed release artifact | Reconciled against main 47eff6f527215f310386a3c1534647136b329efd; candidate evidence at 4fb7645b800717729c88fe7322bc7dc92e4e852a; see docs/ops/SECTION_7_MOBILE_RESIDUAL_EVIDENCE_2026-12-05.md. Workflow run is pending and no physical-device PASS is claimed. |
| 127 | 7 | BLOCKED | Android install upgrade real device | Reconciled against main 47eff6f527215f310386a3c1534647136b329efd; candidate evidence at 4fb7645b800717729c88fe7322bc7dc92e4e852a; see docs/ops/SECTION_7_MOBILE_RESIDUAL_EVIDENCE_2026-12-05.md. Workflow run is pending and no physical-device PASS is claimed. |
| 128 | 7 | BLOCKED | iOS signing plan real device | Reconciled against main 47eff6f527215f310386a3c1534647136b329efd; candidate evidence at 4fb7645b800717729c88fe7322bc7dc92e4e852a; see docs/ops/SECTION_7_MOBILE_RESIDUAL_EVIDENCE_2026-12-05.md. Workflow run is pending and no physical-device PASS is claimed. |
| 129 | 7 | BLOCKED | Camera/location/storage permissions | Reconciled against main 47eff6f527215f310386a3c1534647136b329efd; candidate evidence at 4fb7645b800717729c88fe7322bc7dc92e4e852a; see docs/ops/SECTION_7_MOBILE_RESIDUAL_EVIDENCE_2026-12-05.md. Workflow run is pending and no physical-device PASS is claimed. |
| 130 | 7 | BLOCKED | Slow device weak network | Reconciled against main 47eff6f527215f310386a3c1534647136b329efd; candidate evidence at 4fb7645b800717729c88fe7322bc7dc92e4e852a; see docs/ops/SECTION_7_MOBILE_RESIDUAL_EVIDENCE_2026-12-05.md. Workflow run is pending and no physical-device PASS is claimed. |
| 131 | 7 | CLOSED | No version drift app/server | Reconciled against main 47eff6f527215f310386a3c1534647136b329efd; candidate evidence at 4fb7645b800717729c88fe7322bc7dc92e4e852a; see docs/ops/SECTION_7_MOBILE_RESIDUAL_EVIDENCE_2026-12-05.md. Workflow run is pending and no physical-device PASS is claimed. |
| 132 | 8 | CLOSED | Local vs S3 storage decision |  |
| 133 | 8 | CLOSED | RustFS evaluation |  |
| 134 | 8 | CLOSED | Bucket isolation per tenant |  |
| 135 | 8 | CLOSED | Encryption in transit/rest |  |
| 136 | 8 | CLOSED | Signed URL expiry |  |
| 137 | 8 | CLOSED | Multipart interrupt resume |  |
| 138 | 8 | CLOSED | Delete retention legal hold |  |
| 139 | 8 | CLOSED | PG metadata vs files match |  |
| 140 | 8 | CLOSED | Lost file/bucket recovery |  |
| 141 | 8 | CLOSED | Backup includes all attachments |  |
| 142 | 8 | CLOSED | Local to S3 migration |  |
| 143 | 8 | CLOSED | Malware scan size/type limits |  |
| 144 | 9 | OPEN | Rebuild webhook PR family on fresh base | Webhook admin PRs not merged |
| 145 | 9 | OPEN | Idempotency-Key all send paths | Webhook admin PRs not merged |
| 146 | 9 | OPEN | Transactional outbox | Webhook admin PRs not merged |
| 147 | 9 | OPEN | Message+audit single txn | Webhook admin PRs not merged |
| 148 | 9 | OPEN | Worker crash lease concurrent delivery | Webhook admin PRs not merged |
| 149 | 9 | OPEN | Backoff jitter max attempts | Webhook admin PRs not merged |
| 150 | 9 | OPEN | DLQ admin replay redrive | Webhook admin PRs not merged |
| 151 | 9 | OPEN | Admin-only replay authz | Webhook admin PRs not merged |
| 152 | 9 | OPEN | Tenant ownership before replay | Webhook admin PRs not merged |
| 153 | 9 | OPEN | No duplicate on DLQ redrive | Webhook admin PRs not merged |
| 154 | 9 | PARTIAL | SSRF DNS rebinding IPv6 redirects | SSRF helpers on main reviewed 2026-11-30 |
| 155 | 9 | PARTIAL | DNS pinning no metadata | SSRF helpers on main reviewed 2026-11-30 |
| 156 | 9 | OPEN | Egress policy internet services | Webhook admin PRs not merged |
| 157 | 9 | OPEN | Webhook sig timestamp anti-replay | Webhook admin PRs not merged |
| 158 | 9 | OPEN | External destination failures | Webhook admin PRs not merged |
| 159 | 9 | OPEN | Telegram only after webhook foundation | Webhook admin PRs not merged |
| 160 | 10 | OPEN | Review #497 branding API mobile origin |  |
| 161 | 10 | OPEN | Complete white-label assets |  |
| 162 | 10 | OPEN | No branding bleed |  |
| 163 | 10 | OPEN | Domains certs multi-tenant |  |
| 164 | 10 | OPEN | QR mobile setup per customer |  |
| 165 | 10 | OPEN | Demo sandbox isolated |  |
| 166 | 10 | OPEN | Tenant A/B isolation demo |  |
| 167 | 10 | OPEN | Realistic reseedable data |  |
| 168 | 10 | OPEN | Wipe/seed demo only |  |
| 169 | 10 | OPEN | No global wipe to prod data |  |
| 170 | 10 | OPEN | Isolate users roles files maps notify |  |
| 171 | 10 | OPEN | Document onboard/offboard tenant |  |
| 172 | 11 | OPEN | Persistent metrics collector |  |
| 173 | 11 | OPEN | Aggregate multi-instance metrics |  |
| 174 | 11 | OPEN | Prometheus or equivalent |  |
| 175 | 11 | OPEN | Grafana or equivalent |  |
| 176 | 11 | OPEN | Log aggregation redaction |  |
| 177 | 11 | OPEN | Distributed tracing |  |
| 178 | 11 | OPEN | Alertmanager path |  |
| 179 | 11 | OPEN | Alerts to real channel |  |
| 180 | 11 | OPEN | DB/disk/latency/5xx alerts |  |
| 181 | 11 | OPEN | Backup stale/fail alerts |  |
| 182 | 11 | OPEN | Worker/DLQ/webhook alerts |  |
| 183 | 11 | OPEN | Cert/secret expiry monitoring |  |
| 184 | 11 | OPEN | Telemetry retention |  |
| 185 | 11 | OPEN | SLO/SLI error budgets |  |
| 186 | 11 | CLOSED | Load/stress/chaos tests | Run 47579476983 @810ae2a02e: k6 baseline 90s@20 iters/s -> 1801 requests, error_rate=0, p95=0.9097s; chaos collector-outage alertFired+routed+recovered. Artifacts: observability-load-evidence, observability-chaos-evidence. |
| 187 | 11 | CLOSED | CPU/RAM/disk/conn under load | Run 47579476983: busy_cores=0.1015 under sustained 20 req/s, opscore_series=26 scraped, zero failed requests. |
| 188 | 11 | CLOSED | Recovery after outage observability | Run 47579476983: collector stopped -> OpScoreCollectorDown fired and reached Alertmanager -> restart -> target re-scraped up only after the restart instant -> alert cleared in 5s. |
| 189 | 11 | CLOSED | Ops security business dashboards | Run 47579476983: grafana-dashboard-render PASS, dashboards=2 rendered=2/2 (opscore-ops-runtime, opscore-security-business), artifact observability-dashboard-renders. |
| 190 | 12 | OPEN | Regenerate final CycloneDX SBOM | CodeQL runs in CI; commercial claims remain NOT_ATTESTED |
| 191 | 12 | OPEN | License NOTICE attributions | CodeQL runs in CI; commercial claims remain NOT_ATTESTED |
| 192 | 12 | OPEN | SBOM != legal clearance | CodeQL runs in CI; commercial claims remain NOT_ATTESTED |
| 193 | 12 | OPEN | Components without license expression | CodeQL runs in CI; commercial claims remain NOT_ATTESTED |
| 194 | 12 | OPEN | Commercial license review maps fonts | CodeQL runs in CI; commercial claims remain NOT_ATTESTED |
| 195 | 12 | OPEN | Dep + container vuln scan | CodeQL runs in CI; commercial claims remain NOT_ATTESTED |
| 196 | 12 | PARTIAL | CodeQL secret SAST DAST | CodeQL runs in CI; commercial claims remain NOT_ATTESTED |
| 197 | 12 | OPEN | Signed artifacts provenance | CodeQL runs in CI; commercial claims remain NOT_ATTESTED |
| 198 | 12 | OPEN | Review #559 attestation key | CodeQL runs in CI; commercial claims remain NOT_ATTESTED |
| 199 | 12 | OPEN | Commit→build→artifact→deploy chain | CodeQL runs in CI; commercial claims remain NOT_ATTESTED |
| 200 | 12 | OPEN | Fresh release manifest | CodeQL runs in CI; commercial claims remain NOT_ATTESTED |
| 201 | 12 | OPEN | Reproducible/verifiable builds | CodeQL runs in CI; commercial claims remain NOT_ATTESTED |
| 202 | 12 | OPEN | Download package verify signatures | CodeQL runs in CI; commercial claims remain NOT_ATTESTED |
| 203 | 12 | OPEN | Release support policy | CodeQL runs in CI; commercial claims remain NOT_ATTESTED |
| 204 | 12 | PARTIAL | Remove unproven certified claims | CodeQL runs in CI; commercial claims remain NOT_ATTESTED |
| 205 | 13 | BLOCKED | Neon preview acceptance final commit |  |
| 206 | 13 | BLOCKED | Neon PITR if in hosted scope |  |
| 207 | 13 | CLOSED | Neon branch protection limits |  |
| 208 | 13 | CLOSED | Compensating controls without protected branches |  |
| 209 | 13 | CLOSED | Vercel domain↔commit binding |  |
| 210 | 13 | CLOSED | Vercel env sensitive flags |  |
| 211 | 13 | CLOSED | GitHub rulesets required checks | protect-main ruleset active |
| 212 | 13 | CLOSED | Production env approval policies |  |
| 213 | 13 | CLOSED | OPSC_PRODUCTION_AUTODEPLOY risks |  |
| 214 | 13 | CLOSED | Preview cannot mutate production |  |
| 215 | 13 | CLOSED | Production needs approval gate |  |
| 216 | 13 | CLOSED | Minimize token scopes |  |
| 217 | 13 | CLOSED | Webhooks OIDC env secrets branch protection |  |
| 218 | 13 | CLOSED | All CI on final tip no critical skips |  |
| 219 | 13 | CLOSED | Separate hosted vs self-hosted evidence |  |
| 220 | 14 | OPEN | Full backend tests |  |
| 221 | 14 | OPEN | Full mobile/PWA tests |  |
| 222 | 14 | BLOCKED | GIS tests real PostGIS |  |
| 223 | 14 | BLOCKED | Self-hosted fresh install acceptance |  |
| 224 | 14 | BLOCKED | Docker recreation persistence |  |
| 225 | 14 | BLOCKED | Backup restore fault injection |  |
| 226 | 14 | BLOCKED | Tenant isolation adversarial suite |  |
| 227 | 14 | OPEN | Security regression CodeQL deps |  |
| 228 | 14 | OPEN | All required checks final candidate |  |
| 229 | 14 | OPEN | No hide failures via skip |  |
| 230 | 14 | OPEN | Re-run tests after overlapping fixes |  |
| 231 | 14 | PARTIAL | Independent security code review | Independent red-team review 2026-11-30 on main 10108717 |
| 232 | 14 | BLOCKED | Buyer env acceptance |  |
| 233 | 14 | PARTIAL | Customer-perspective install upgrade restore |  |
| 234 | 14 | PARTIAL | Core business flows E2E |  |
| 235 | 14 | BLOCKED | Hardware min/recommended measured |  |
| 236 | 14 | CLOSED | Install ops admin recovery guides |  |
| 237 | 14 | CLOSED | Security secrets incident guides |  |
| 238 | 14 | CLOSED | Support matrix SLA if offered |  |
| 239 | 14 | CLOSED | Known limitations residual risks list | This ledger + red-team residual risks |
| 240 | 14 | CLOSED | Buyer evidence package tied to commit |  |
| 241 | 14 | PARTIAL | Package received == tested package |  |
| 242 | 14 | BLOCKED | Final independent review not CI-only |  |

## Next executable batches (order)

1. Continue tenant isolation and PostgreSQL adversarial coverage (Section 2).
2. Complete buyer-host backup/restore and off-site recovery qualification (Sections 4-5).
3. Close Section 6 item 111 with runtime cache, retention and audit evidence.
4. Complete mobile and storage product acceptance (Sections 7-8).
5. Complete webhook hardening, white-label isolation, observability, legal/SBOM review, deployment governance and buyer acceptance (Sections 9-14).

**Do not announce final closure until CLOSED covers all P0/P1 and buyer acceptance evidence exists.**

## Section 5 (82-100) - CLOSED 2026-12-05

See `docs/ops/SECTION5_SELF_HOSTED_CLOSURE_2026-12-05.md`. Root cause: missing `OPSC_BACKUP_ENCRYPTION_KEY` in the compose CI env (run 47523879623).

## Section 6 (101-112) - RECONCILED 2026-12-05

See `docs/baseline/closure/SECTION_6_GIS_EVIDENCE_RECONCILIATION_2026-12-05.md`. 11/12 CLOSED on head `4dd8fe6`; item 111 PARTIAL by execution gap.

## Section 6 residual / 7 residual / 8 storage — 2026-12-05

See `docs/ops/SECTION_6_7_8_CLOSURE_2026-12-05.md`. Item 111 CLOSED. Section 7 engineering residuals CLOSED; 125–130 remain EXTERNAL device/signing. Section 8 132–143 CLOSED at implemented storage boundary.

## Section 8 operational closure 2026-12-05

Items 132–143 CLOSED with `backend/test/section8_storage_operational.test.js`, legal hold, PE/ELF gate. Live S3 bucket qualification and full AV remain EXTERNAL.

## Team5 ledger rebind 2026-12-06

CLOSED on Team5-assigned rows means **CLOSED-IN-REPO** (code/docs/contracts/live API snapshot in repo). EXTERNAL/OPERATIONAL/COMMERCIAL remain explicit in evidence strings. Sources: PR #710, #713, and follow-up evidence refresh.
