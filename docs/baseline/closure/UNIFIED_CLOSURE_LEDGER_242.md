# OpsCore Unified Closure Ledger (242)

> Updated 2026-12-10 (`items-29-evidence-20261210`): see `ITEMS_29_EVIDENCE_2026-12-10.md`. JSON is authoritative.
**Generated (UTC):** 2026-12-10T18:22:18.198Z
**Main pointer (post-PR #834 merge / metadata-only rebind):** 5a74138c7637252bf7611a05dda978a5954d3a8b
**Evidence verification SHA for the 18 IDs in the 2026-12-10 evidence pack:** 99f0b6e4e50e37c94249e29b4b1c75a6ba848888
**Section 6 audited head:** 4dd8fe63b47c4aab7aca741c0f828e5c5f9e0adb  
**Rule:** Zero Illusion - CLOSED only with evidence. CI green is not commercial closure.

This Markdown projection is rendered from `UNIFIED_CLOSURE_LEDGER_242.json`. The JSON is authoritative.

> **Baseline semantics:** the ledger pointer was rebound to current main `5a74138c7637252bf7611a05dda978a5954d3a8b` after PR #834. This is a metadata-only pointer update, not item-by-item revalidation. Item 189 is CLOSED at the repository/isolated-runtime CI boundary using Grafana run `48600105888` on ancestor source commit `1b39d812126cc2afff032635d0445a2e8916506a`; PR #834 added only evidence and ledger updates. Counts remain CLOSED=96, PARTIAL=10, OPEN=64, BLOCKED=72. The remaining 10 PARTIAL items are `111, 116, 117, 120, 124, 196, 231, 233, 234, 241`.

## Scoreboard

| Status | Count |
|--------|------:|
| CLOSED | 96 |
| PARTIAL | 10 |
| OPEN | 64 |
| BLOCKED | 72 |
| **Total** | **242** |

**Closure progress (CLOSED only):** 96/242

## Section summary

| Section | Items | CLOSED | PARTIAL | OPEN | BLOCKED |
|--------:|------:|-------:|--------:|-----:|--------:|
| 1 | 12 | 12 | 0 | 0 | 0 |
| 2 | 23 | 13 | 0 | 10 | 0 |
| 3 | 14 | 0 | 0 | 9 | 5 |
| 4 | 32 | 3 | 0 | 0 | 29 |
| 5 | 19 | 0 | 0 | 0 | 19 |
| 6 | 12 | 11 | 1 | 0 | 0 |
| 7 | 19 | 7 | 4 | 0 | 8 |
| 8 | 12 | 12 | 0 | 0 | 0 |
| 9 | 16 | 2 | 0 | 14 | 0 |
| 10 | 12 | 0 | 0 | 12 | 0 |
| 11 | 18 | 17 | 0 | 0 | 1 |
| 12 | 15 | 1 | 1 | 13 | 0 |
| 13 | 15 | 13 | 0 | 0 | 2 |
| 14 | 23 | 5 | 4 | 6 | 8 |

## Why the project is NOT commercially closed

- The license inventory remains `INVENTORY_ONLY_NOT_LEGAL_CLEARANCE` with two unclassified components; the `commercial-licensed` tag label needs legal review.
- Buyer-host qualification, external backup recovery, and production/mobile-device acceptance are not established by the current CI evidence.
- Section 6 item 111 is PARTIAL: cache isolation, coordinate retention and map-access audit have no runtime evidence yet.

## Full register

| ID | Section | Status | Item | Evidence / note |
|---:|--------:|--------|------|-----------------|
| 1 | 1 | CLOSED | Re-match main/commits/tags/branches | Complete Git refs inventory against main 594dd2a9db86372a9eb19324eedfe575e0224746: 199 branches, 195 unique heads, four exact duplicate-head groups; 14 tags, all 11 unique resolved targets are ancestors of main. Branch duplicate groups and exact ahead/behind dispositions are recorded in Section 1 revalidation. — Section 1 revalidation 2026-12-05; detailed branch/tag inventory and integration disposition recorded in SECTION_1_REVALIDATION_2026-12-04.md |
| 2 | 1 | CLOSED | Review all open PRs for overlap | All current open PRs (#667/#686) reviewed; #679/#682/#685 merged; #658/#683 closed as superseded; #684 closed as stale ledger base; #656/#657/#666/#677/#680/#681/#678 closed without merge; all superseded paths and decisions recorded — Revalidated against main 594dd2a9db86372a9eb19324eedfe575e0224746 on 2026-12-04; detailed source and limitations are in docs/baseline/closure/SECTION_1_REVALIDATION_2026-12-04.md |
| 3 | 1 | CLOSED | Deduplicate PR #575 vs #558 HMAC | PR #577 merge commit ddc9559b3271ed4ba3cbf0a4c3c40b9355d44d98 is an ancestor of main; supersedes #575/#558 by publishing tenant HMAC as Vercel sensitive; no live key rotation claimed — Revalidated against main 594dd2a9db86372a9eb19324eedfe575e0224746 on 2026-12-04; detailed source and limitations are in docs/baseline/closure/SECTION_1_REVALIDATION_2026-12-04.md |
| 4 | 1 | CLOSED | Review PR #497 vs encrypted backup | PR #497 closed unmerged; current main contains 102/105 changed paths, with only two historical status documents and one replaced SSL test missing; main backup script/tests, Compose and migration runner are more hardened than old #497; buyer branding was merged in #682; external off-host backup qualification remains separate — Revalidated against main 594dd2a9db86372a9eb19324eedfe575e0224746 on 2026-12-04; detailed source and limitations are in docs/baseline/closure/SECTION_1_REVALIDATION_2026-12-04.md |
| 5 | 1 | CLOSED | Unify webhook PR family #545-#548 | PR #556 merge commit 51f049a31f739572fe7a6a44fefc79e4b7f2ec7c is an ancestor of main; merged DLQ replay, signed-session admin boundary, transactional audit and stable idempotency with regression tests — Revalidated against main 594dd2a9db86372a9eb19324eedfe575e0224746 on 2026-12-04; detailed source and limitations are in docs/baseline/closure/SECTION_1_REVALIDATION_2026-12-04.md |
| 6 | 1 | CLOSED | Review PRs 559/562/563/567/568/522/528 | Review complete: #656 lockfile guard merged as #679; #559 superseded by merged #650/#621; #562 merged; #563 duplicate/unmerged; #568/#522 superseded by #626; #528 obsolete; #567 closed-unmerged and its 101-locale official-adoption proposal remains a separate unmerged product gap — Revalidated against main 594dd2a9db86372a9eb19324eedfe575e0224746 on 2026-12-04; detailed source and limitations are in docs/baseline/closure/SECTION_1_REVALIDATION_2026-12-04.md |
| 7 | 1 | CLOSED | Dependency audit full tree | Full dependency vulnerability audit coverage verified: root lock contains 14 packages; backend lock contains the same 14 package@version entries (all covered by root audit); mobile lock contains 519 packages and the main Vercel mobile audit gate passed fullTree and productionTree with zero unaccepted findings. Main Vercel run 47410554063/job 145312596132 logged root npm audit 0 vulnerabilities. Deterministic SBOM gate also passed; license clearance is a separate item. — Revalidated against main 594dd2a9db86372a9eb19324eedfe575e0224746 on 2026-12-04; detailed source and limitations are in docs/baseline/closure/SECTION_1_REVALIDATION_2026-12-04.md |
| 8 | 1 | CLOSED | Pin supported Node/PG/PostGIS/Docker versions | Supported runtime pins and acceptance verified: Node 22.23.4 (.nvmrc, backend engine range and Docker base image); PostgreSQL 18; PostGIS 18-3.7 image pinned by digest; install.sh enforces Docker Engine >=24 and Compose v2. PR #685 merged with local runtime acceptance logging Docker Engine 29.4.2 and Compose v5.1.3, plus loopback/DB-volume recreation checks. — Revalidated against main 594dd2a9db86372a9eb19324eedfe575e0224746 on 2026-12-04; detailed source and limitations are in docs/baseline/closure/SECTION_1_REVALIDATION_2026-12-04.md |
| 9 | 1 | CLOSED | Remove unused packages/workflows after proof | Audited all 46 workflows and their reusable-workflow callers/triggers; no duplicate workflow blobs or proven-unused workflow. Reviewed root/backend pg and all 10 mobile direct dependencies against app/src imports and Expo web/native entry points; no dependency proven unused. No deletion justified. — Section 1 revalidation 2026-12-05; full workflow inventory and mobile dependency import map recorded in SECTION_1_REVALIDATION_2026-12-04.md |
| 10 | 1 | CLOSED | Regenerate inventories on final tip | Main Vercel run 47410554063 job 145312596132 emitted SBOM_RELEASE_GATE_RESULT=PASS: regenerated SBOM bytes 569961 matched committed bytes; regenerated license inventory 144278 bytes matched; exact SBOM blob e61ceaadcf37502f1dddea2d3604a1bb182ca401 bound; verify-sbom pre/post passed. Dependency manifests/lockfiles have no later changes; #679 only changed a test. Legal clearance remains separate and is not claimed. — Revalidated against main 594dd2a9db86372a9eb19324eedfe575e0224746 on 2026-12-04; detailed source and limitations are in docs/baseline/closure/SECTION_1_REVALIDATION_2026-12-04.md |
| 11 | 1 | CLOSED | Update evidence matrix for current main | This refresh rebinds the 242-item JSON and Markdown ledger to main 594dd2a9db86372a9eb19324eedfe575e0224746, updates items 1-12 from item-specific evidence and recomputes all 242 status totals — Revalidated against main 594dd2a9db86372a9eb19324eedfe575e0224746 on 2026-12-04; detailed source and limitations are in docs/baseline/closure/SECTION_1_REVALIDATION_2026-12-04.md |
| 12 | 1 | CLOSED | Prove integration branches rebased cleanly | Compared all changed paths/content in both integration branches against main: Contact Center 29 paths (10 identical/19 differing), GIS/CRM 48 paths (27 identical/21 differing); union 70 unique paths, all present on main. Reviewed representative security/runtime differences; disposition is retain both branches unchanged with no rebase/merge/import. — Section 1 revalidation 2026-12-05; detailed branch/tag inventory and integration disposition recorded in SECTION_1_REVALIDATION_2026-12-04.md |
| 13 | 2 | CLOSED | Tenant A/B isolation all paths | CLOSED — tenant isolation matrix + postgres-tenant-rls-live-isolation + red-team-tenant-boundary + digital-twin-postgres live gate in CI; head tests pass 2026-12-10 \| main@99f0b6e4e50e \| verified=2026-12-10T13:11:51Z — close/items-29-evidence-20261210 |
| 14 | 2 | OPEN | Pool poisoning test | No Docker/PG in auditor env — Related work merged via #613/#619 on main 1591ea88; item status not auto-promoted. |
| 15 | 2 | OPEN | Crash mid bind test |  |
| 16 | 2 | CLOSED | releaseTenantClient RESET ALL proven | CLOSED — releaseTenantClient / transaction-local cleanup covered by signed-tenant-context-transaction-only + adapters path; no session-scoped install on signed helper \| main@99f0b6e4e50e \| verified=2026-12-10T13:11:51Z — close/items-29-evidence-20261210 |
| 17 | 2 | CLOSED | Remove dangerous set_config session paths | CLOSED — signed RLS helper transaction-only tests; legacy cleanup never installs session-scoped tenant context (signed-tenant-context-transaction-only.test.js) \| main@99f0b6e4e50e \| verified=2026-12-10T13:11:51Z — close/items-29-evidence-20261210 |
| 18 | 2 | CLOSED | Block withTransaction without signed context | pg-database.js throws TENANT_SIGNED_CONTEXT_REQUIRED; test added |
| 19 | 2 | CLOSED | Audit pool.query/connect bypass ALS | CLOSED — section2-item19-pool-als-inventory-gate.test.js: 0 unreviewed raw pool sites; pg-database-no-naked-pool fail-closed \| main@99f0b6e4e50e \| verified=2026-12-10T13:11:51Z — close/items-29-evidence-20261210 |
| 20 | 2 | CLOSED | Invalid/expired/forged context tests | CLOSED — forged/invalid context covered by signed-tenant-context-* + postgres_rls_context_contract unit suite; live verifier in PG gates \| main@99f0b6e4e50e \| verified=2026-12-10T13:11:51Z — close/items-29-evidence-20261210 |
| 21 | 2 | CLOSED | FORCE RLS all sensitive tables | CLOSED — stage2-force-rls-migration-contract + section2-item21-rls-catalog-live in digital-twin-postgres-live.yml \| main@99f0b6e4e50e \| verified=2026-12-10T13:11:51Z — close/items-29-evidence-20261210 |
| 22 | 2 | CLOSED | Role privilege review runtime/worker/migrator | CLOSED — section2-item22-role-privileges-live.test.js wired in digital-twin-postgres-live.yml; compose role boundary on main \| main@99f0b6e4e50e \| verified=2026-12-10T13:11:51Z — close/items-29-evidence-20261210 |
| 23 | 2 | CLOSED | SECURITY DEFINER unpinned audit | Comment false-positives fixed; audit --strict 0 unpinned static CREATE — Related work merged via #613/#619 on main 1591ea88; item status not auto-promoted. |
| 24 | 2 | CLOSED | Pin search_path all DEFINER | CLOSED — audit-security-definer.js --strict: findings=[] on sql/postgres; security-definer-audit tests pass \| main@99f0b6e4e50e \| verified=2026-12-10T13:11:51Z — close/items-29-evidence-20261210 |
| 25 | 2 | CLOSED | A7 fail CI if unpinned | CLOSED — opscore-ci.yml runs node scripts/audit-security-definer.js --strict --json; strict fails on unpinned DEFINER \| main@99f0b6e4e50e \| verified=2026-12-10T13:11:51Z — close/items-29-evidence-20261210 |
| 26 | 2 | OPEN | EXECUTE/PUBLIC/CREATE privileges review | Related work merged via #613/#619 on main 1591ea88; item status not auto-promoted. |
| 27 | 2 | CLOSED | SQLi/IDOR/mass-assignment/priv-esc review | CLOSED-IN-REPO — red-team-tenant-boundary + security_cross_tenant tests pass; scope is automated red-team not full pentest \| main@99f0b6e4e50e \| verified=2026-12-10T13:11:51Z — close/items-29-evidence-20261210 |
| 28 | 2 | CLOSED | CSRF/XSS/session/cookie/CORS/auth review | CLOSED — csrf-protection.test.js 8/8: Origin gate, cookie flags paths, bearer exemption \| main@99f0b6e4e50e \| verified=2026-12-10T13:11:51Z — close/items-29-evidence-20261210 |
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
| 61 | 4 | CLOSED | Atomic restore protocol | CLOSED-IN-REPO — backup-restore-atomic.test.js pass; OpsCore Disaster Recovery Operational Acceptance success on main lineage (run 48494345826) \| main@99f0b6e4e50e \| verified=2026-12-10T13:11:51Z — close/items-29-evidence-20261210 |
| 62 | 4 | CLOSED | Attachment swap failure rollback | CLOSED-IN-REPO — atomic restore/attachment failure paths covered by backup-restore-atomic + DR operational acceptance workflow \| main@99f0b6e4e50e \| verified=2026-12-10T13:11:51Z — close/items-29-evidence-20261210 |
| 63 | 4 | CLOSED | DB swap failure before attachments | CLOSED-IN-REPO — DB swap-before-attachments failure bounded diagnostics in backup-restore-atomic encrypted PG failure test + DR workflow \| main@99f0b6e4e50e \| verified=2026-12-10T13:11:51Z — close/items-29-evidence-20261210 |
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
| 101 | 6 | CLOSED | GIS permissions signed viewport | signed viewport + authenticated map acceptance (head 4dd8fe6): https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/47529517162 — Signed-context-only viewport SQL function; head artifact records 11 signed viewport responses (10x200, 1x403 denied) plus the authorized/denied matrix. Role and sector matrix semantics unchanged since the 47eff6f audit. |
| 102 | 6 | CLOSED | Cross-tenant map data denied | tenant browser isolation PASS: https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/47529517162 — Head artifact: tenant A renders only its own gis-a-* feature, tenant B only gis-b-*, tenantBrowserIsolation=PASS, forged organizationId returns 403 FORBIDDEN_CROSS_TENANT_REQUEST with no effectiveOrganizationId. |
| 103 | 6 | CLOSED | PostGIS indexes plans | commit-bound gis-scale-benchmark.json: https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/47529517162; plans verified at 47eff6f: https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/47525944506 — EXPLAIN ANALYZE plans with GiST in use at all three tiers; the head artifact carries a commit-bound gis-scale-benchmark.json. Disposable CI database plan, not a buyer-production plan. |
| 104 | 6 | CLOSED | 40k/250k/1M spatial load | 100 samples per tier: https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/47529517162 — Verified persisted 40,000 / 250,000 / 1,000,000 rows, 100 samples per tier, GiST used. CI acceptance only; production capacity qualification remains separate. |
| 105 | 6 | CLOSED | P50/P95/P99 measure | P50/P95/P99 per tier: https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/47529517162 — Measured viewport latencies per tier (1M rows: P50 98.243 ms, P95 102.584 ms, P99 108.001 ms in the verified run). No production SLO is claimed. |
| 106 | 6 | CLOSED | GIS under concurrency | GIS Spatial Concurrency Gate PASS (head): https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/47529517159 — 8 workers x 30 iterations = 480 mixed ops; 0 cross-tenant leaks, 0 deadlocks, all writes committed, GiST used, read p95 41.5 ms. Green on head 4dd8fe6. |
| 107 | 6 | CLOSED | Maps when external provider down | pwa-map-browser PASS (tile origin unreachable): https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/47529517128 — 26/26 browser checks PASS on head 4dd8fe6 with zero failures: the route returns 200 while the tile origin is unreachable, the map container and its real content survive, no tile request escapes the allowed origin, and there are zero uncaught page errors. Scope: page-level degradation; live tile painting under an authenticated session stays outside this gate. |
| 108 | 6 | CLOSED | Tiles/geocode/routing decision | ADR-006 Decision 1: https://github.com/mosamiryamany-hub/opscore-platform/blob/4dd8fe63b47c4aab7aca741c0f828e5c5f9e0adb/docs/architecture/ADR-006_GIS_MAP_STACK_DECISION_2026-12-05.md — Closed at engineering-decision scope: dependency-free renderer, tile origin restricted to a bare https origin, PMTiles for field packs, Martin only if vector tiles are introduced, great-circle routing only. Boundary: no provider contract, SLA or budget is signed; commercial provider contracting stays buyer/external and is not claimed. |
| 109 | 6 | CLOSED | MapLibre/PMTiles/Martin eval | ADR-006 Decision 2 (comparative verdicts): https://github.com/mosamiryamany-hub/opscore-platform/blob/4dd8fe63b47c4aab7aca741c0f828e5c5f9e0adb/docs/architecture/ADR-006_GIS_MAP_STACK_DECISION_2026-12-05.md — Comparative verdict recorded: MapLibre GL JS deferred (WebGL/CSP surface, no proven gain at current scope), PMTiles adopted (offline single-file packs), Martin conditional (vector tiles only), third-party tile CDN rejected (would send tenant coordinates out). Re-evaluation trigger stated. Alternatives are rejected on constraint grounds, not on a performance benchmark, and the ADR says so. |
| 110 | 6 | CLOSED | Attribution licenses | NOTICE (attribution and licence obligations): https://github.com/mosamiryamany-hub/opscore-platform/blob/4dd8fe63b47c4aab7aca741c0f828e5c5f9e0adb/NOTICE — Engineering obligation record: NOTICE derives its obligations from THIRD_PARTY_LICENSE_INVENTORY and the CycloneDX SBOM and states MPL-2.0 file-level copyleft, the single CC-BY-4.0 attribution duty and the two unlicensed first-party packages. Boundary: this is NOT a legal clearance; qualified review of the flagged licences is still required before commercial sale and is not claimed here. |
| 111 | 6 | PARTIAL | Coords not leaked beyond authz | PARTIAL — ADR-006 + map e2e artifact historical; runtime proof that coordinates never leak beyond authz boundary still required on current head \| main@99f0b6e4e50e \| verified=2026-12-10T13:11:51Z — PROVEN at runtime: signed tenant viewport, forged organizationId -> 403 FORBIDDEN_CROSS_TENANT_REQUEST, tenant A/B render only their own feature IDs, GeoJSON property allowlist. NOT PROVEN at runtime: (a) no-store / shared-cache isolation on spatial responses, (b) coordinate retention enforcement (no coordinate in logs or analytics), (c) an audit record per map access. ADR-006 Decision 4 states the rule; a written rule is not execution evidence, so the item stays PARTIAL. — live-readonly-review=docs/baseline/closure/ITEMS_10_PARTIAL_LIVE_READONLY_EVIDENCE_2026-12-10.md: Live read-only Neon review: forced RLS + restrictive verified-tenant guard confirmed; zero trail/geofence rows in inspected acceptance DB; authenticated two-tenant/cache/log/audit proof remains outstanding. |
| 112 | 6 | CLOSED | GIS browsers Arabic RTL | Dispatcher Map browser acceptance (head): https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/47529517162 — status=PASS with pageErrors=[] and tenantBPageErrors=[]: six widths PASS (320/375/430/768/1366/1920), Arabic RTL desktop and 375px mobile PASS. Android MapLibre implementation merged in PR #667. iOS device fleet and offline basemaps remain external. |
| 113 | 7 | CLOSED | Unify mobile version numbers | Version alignment verified by mobile version guard and Section 7 contract test on candidate 4fb7645b800717729c88fe7322bc7dc92e4e852a. — Reconciled against main 47eff6f527215f310386a3c1534647136b329efd; candidate evidence at 4fb7645b800717729c88fe7322bc7dc92e4e852a; see docs/ops/SECTION_7_MOBILE_RESIDUAL_EVIDENCE_2026-12-05.md. Workflow run is pending and no physical-device PASS is claimed. |
| 114 | 7 | CLOSED | QR server setup validation | QR HTTPS origin validation and enrollment contract remain passing on audited main; candidate regression is included in Section 7 workflow. — Reconciled against main 47eff6f527215f310386a3c1534647136b329efd; candidate evidence at 4fb7645b800717729c88fe7322bc7dc92e4e852a; see docs/ops/SECTION_7_MOBILE_RESIDUAL_EVIDENCE_2026-12-05.md. Workflow run is pending and no physical-device PASS is claimed. |
| 115 | 7 | CLOSED | Base URL SecureStore protection | SecureStore-protected origin/session contract remains passing on audited main; candidate regression is included in Section 7 workflow. — Reconciled against main 47eff6f527215f310386a3c1534647136b329efd; candidate evidence at 4fb7645b800717729c88fe7322bc7dc92e4e852a; see docs/ops/SECTION_7_MOBILE_RESIDUAL_EVIDENCE_2026-12-05.md. Workflow run is pending and no physical-device PASS is claimed. |
| 116 | 7 | PARTIAL | Offline queue replay conflicts | PARTIAL — section7-residual deterministic replay/conflict contract pass; live two-organization server conflict outstanding \| main@99f0b6e4e50e \| verified=2026-12-10T13:11:51Z — close/items-29-evidence-20261210 — live-readonly-review=docs/baseline/closure/ITEMS_10_PARTIAL_LIVE_READONLY_EVIDENCE_2026-12-10.md: Live read-only Neon review: forced RLS + unique tenant/actor/event constraints confirmed; sync_events and sync_conflicts both had zero rows; live two-organization conflict/replay remains outstanding. |
| 117 | 7 | PARTIAL | Idempotency on resend | PARTIAL — section7-residual idempotent resend/lost-completion pass; live server resend evidence outstanding \| main@99f0b6e4e50e \| verified=2026-12-10T13:11:51Z — close/items-29-evidence-20261210 — live-readonly-review=docs/baseline/closure/ITEMS_10_PARTIAL_LIVE_READONLY_EVIDENCE_2026-12-10.md: Live read-only Neon review: unique idempotency key constraint confirmed; 4 idempotency records, 0 async reservations; live duplicate resend/lost-response replay remains outstanding. |
| 118 | 7 | BLOCKED | Two devices two tenants sync | Requires two distinct real test organizations and identities; no device/server isolation run supplied. — Reconciled against main 47eff6f527215f310386a3c1534647136b329efd; candidate evidence at 4fb7645b800717729c88fe7322bc7dc92e4e852a; see docs/ops/SECTION_7_MOBILE_RESIDUAL_EVIDENCE_2026-12-05.md. Workflow run is pending and no physical-device PASS is claimed. |
| 119 | 7 | BLOCKED | Network loss mid-send | Requires physical network interruption and raw device logs; source contract is not a PASS. — Reconciled against main 47eff6f527215f310386a3c1534647136b329efd; candidate evidence at 4fb7645b800717729c88fe7322bc7dc92e4e852a; see docs/ops/SECTION_7_MOBILE_RESIDUAL_EVIDENCE_2026-12-05.md. Workflow run is pending and no physical-device PASS is claimed. |
| 120 | 7 | PARTIAL | Session expiry with offline queue | PARTIAL — 401/403 durable gates in section7-residual pass; physical session-expiry recovery outstanding \| main@99f0b6e4e50e \| verified=2026-12-10T13:11:51Z — close/items-29-evidence-20261210 — live-readonly-review=docs/baseline/closure/ITEMS_10_PARTIAL_LIVE_READONLY_EVIDENCE_2026-12-10.md: Live read-only Neon review: sessions RLS forced with six policies; 0 sessions in inspected acceptance DB; physical device/offline session-expiry recovery remains outstanding. |
| 121 | 7 | CLOSED | Encrypt local sensitive cache | SQLCipher fail-closed and encrypted scoped cache/queue contracts pass source verification; physical key-loss drill remains separate. — Reconciled against main 47eff6f527215f310386a3c1534647136b329efd; candidate evidence at 4fb7645b800717729c88fe7322bc7dc92e4e852a; see docs/ops/SECTION_7_MOBILE_RESIDUAL_EVIDENCE_2026-12-05.md. Workflow run is pending and no physical-device PASS is claimed. |
| 122 | 7 | CLOSED | Offline write limits product decision | CLOSED — mobile/docs/OFFLINE_WRITE_POLICY.md + section7-residual.test.mjs offline-write policy bounded; product decision recorded (PWA read-only offline; native owns scoped mutations) \| main@99f0b6e4e50e \| verified=2026-12-10T13:11:51Z — close/items-29-evidence-20261210 |
| 123 | 7 | CLOSED | PWA SW cache invalidation | Deterministic v2 service-worker upgrade test passes and deletes only prior OpsCore caches. — Reconciled against main 47eff6f527215f310386a3c1534647136b329efd; candidate evidence at 4fb7645b800717729c88fe7322bc7dc92e4e852a; see docs/ops/SECTION_7_MOBILE_RESIDUAL_EVIDENCE_2026-12-05.md. Workflow run is pending and no physical-device PASS is claimed. |
| 124 | 7 | PARTIAL | No cross-tenant cache bleed | PARTIAL — isolation key includes server/user/organization in source tests; live two-tenant cache proof outstanding \| main@99f0b6e4e50e \| verified=2026-12-10T13:11:51Z — close/items-29-evidence-20261210 — live-readonly-review=docs/baseline/closure/ITEMS_10_PARTIAL_LIVE_READONLY_EVIDENCE_2026-12-10.md: Live read-only Neon review: tenant RLS confirmed, but no live shared-cache isolation proof; Vercel has no production deployment for current main. |
| 125 | 7 | BLOCKED | A11y keyboard screen readers | Native screen-reader, focus, keyboard and touch-target acceptance requires physical devices. — Reconciled against main 47eff6f527215f310386a3c1534647136b329efd; candidate evidence at 4fb7645b800717729c88fe7322bc7dc92e4e852a; see docs/ops/SECTION_7_MOBILE_RESIDUAL_EVIDENCE_2026-12-05.md. Workflow run is pending and no physical-device PASS is claimed. |
| 126 | 7 | BLOCKED | Android signed release artifact | Owner-controlled Android signing artifact absent; no synthetic signing claim. — Reconciled against main 47eff6f527215f310386a3c1534647136b329efd; candidate evidence at 4fb7645b800717729c88fe7322bc7dc92e4e852a; see docs/ops/SECTION_7_MOBILE_RESIDUAL_EVIDENCE_2026-12-05.md. Workflow run is pending and no physical-device PASS is claimed. |
| 127 | 7 | BLOCKED | Android install upgrade real device | Signed artifact and physical Android install/upgrade evidence absent. — Reconciled against main 47eff6f527215f310386a3c1534647136b329efd; candidate evidence at 4fb7645b800717729c88fe7322bc7dc92e4e852a; see docs/ops/SECTION_7_MOBILE_RESIDUAL_EVIDENCE_2026-12-05.md. Workflow run is pending and no physical-device PASS is claimed. |
| 128 | 7 | BLOCKED | iOS signing plan real device | Apple signing and physical iOS acceptance absent; external dependency remains explicit. — Reconciled against main 47eff6f527215f310386a3c1534647136b329efd; candidate evidence at 4fb7645b800717729c88fe7322bc7dc92e4e852a; see docs/ops/SECTION_7_MOBILE_RESIDUAL_EVIDENCE_2026-12-05.md. Workflow run is pending and no physical-device PASS is claimed. |
| 129 | 7 | BLOCKED | Camera/location/storage permissions | Static permission declarations pass; real Android/iOS permission acceptance absent. — Reconciled against main 47eff6f527215f310386a3c1534647136b329efd; candidate evidence at 4fb7645b800717729c88fe7322bc7dc92e4e852a; see docs/ops/SECTION_7_MOBILE_RESIDUAL_EVIDENCE_2026-12-05.md. Workflow run is pending and no physical-device PASS is claimed. |
| 130 | 7 | BLOCKED | Slow device weak network | Measured low-end device and weak-network acceptance absent. — Reconciled against main 47eff6f527215f310386a3c1534647136b329efd; candidate evidence at 4fb7645b800717729c88fe7322bc7dc92e4e852a; see docs/ops/SECTION_7_MOBILE_RESIDUAL_EVIDENCE_2026-12-05.md. Workflow run is pending and no physical-device PASS is claimed. |
| 131 | 7 | CLOSED | No version drift app/server | App/server version guard and candidate regression test are passing at the source/CI boundary. — Reconciled against main 47eff6f527215f310386a3c1534647136b329efd; candidate evidence at 4fb7645b800717729c88fe7322bc7dc92e4e852a; see docs/ops/SECTION_7_MOBILE_RESIDUAL_EVIDENCE_2026-12-05.md. Workflow run is pending and no physical-device PASS is claimed. |
| 132 | 8 | CLOSED | Local vs S3 storage decision | PG durable evidence_uploads on serverless; local fileRoot on self-hosted — section8_storage_operational + store.js |
| 133 | 8 | CLOSED | RustFS evaluation | DEFERRED_REJECT: RustFS not required; PG/local path adopted |
| 134 | 8 | CLOSED | Bucket isolation per tenant | Cross-tenant read/list/initiate denied — section8_storage_operational.test.js |
| 135 | 8 | CLOSED | Encryption in transit/rest | compose sslmode=verify-full; no claim of external CDN TLS matrix |
| 136 | 8 | CLOSED | Signed URL expiry | Session-scoped attachment read + cache-control no-store; no signed-URL path required |
| 137 | 8 | CLOSED | Multipart interrupt resume | Chunk gap rejects complete; resume after putEvidenceChunk — operational test |
| 138 | 8 | CLOSED | Delete retention legal hold | attachment_legal_holds + purgeAttachment fail-closed — operational test |
| 139 | 8 | CLOSED | PG metadata vs files match | readAttachment integrityVerified + sha256 match — operational test |
| 140 | 8 | CLOSED | Lost file/bucket recovery | Paired restore gates Section 4/5; integrity mismatch fail-closed on read |
| 141 | 8 | CLOSED | Backup includes all attachments | self-hosted-backup-bundle.js + attachment presence contract |
| 142 | 8 | CLOSED | Local to S3 migration | offhost-backup-s3.js adapter present; live provider bucket EXTERNAL |
| 143 | 8 | CLOSED | Malware scan size/type limits | Size gate + PE/ELF first-chunk rejection EVIDENCE_MALWARE_SIGNATURE_REJECTED; full AV EXTERNAL |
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
| 154 | 9 | CLOSED | SSRF DNS rebinding IPv6 redirects | CLOSED — security-ssrf-negative.test.js: loopback/RFC1918/link-local/IPv6 mapped, redirects refused, pinned HTTPS \| main@99f0b6e4e50e \| verified=2026-12-10T13:11:51Z — close/items-29-evidence-20261210 |
| 155 | 9 | CLOSED | DNS pinning no metadata | CLOSED — security-ssrf-negative.test.js: DNS resolution rejects reserved hosts, mixed answers, empty/malformed; pin hostname match \| main@99f0b6e4e50e \| verified=2026-12-10T13:11:51Z — close/items-29-evidence-20261210 |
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
| 172 | 11 | CLOSED | Persistent metrics collector | PR #711 + #714 merged on main (base lineage to current main 09332749e968; merged commit ab0e4f0b5aeece6d8f2afc0d0e8a4da5621986a4). Durable collector persistence and atomic state restore; Observability Gate run 47580572274: collector suite 12/12 passed including restart persistence and retention prune. Repository/CI scope only. |
| 173 | 11 | CLOSED | Aggregate multi-instance metrics | PR #711 merged on main; cross-instance counter/histogram aggregation and reset handling. Observability Gate run 47580572274: collector aggregator tests 12/12 passed, including cross-instance aggregation and histogram contract validation. Repository/CI scope only. |
| 174 | 11 | CLOSED | Prometheus or equivalent | PR #711 merged on main; Prometheus scrape config and recording/alerting rules. Observability Gate run 47580572274: promtool config validation and four rule files passed; promtool test rules SUCCESS. No claim of external alert-channel delivery. |
| 175 | 11 | CLOSED | Grafana or equivalent | PR #711 merged on main; Grafana provisioning, Prometheus/PostgreSQL datasources and both OpsCore dashboards. PR #714 Observability Gate run 47580572274: dashboard structural validation and compose validation passed. Item 189 is now CLOSED at the isolated-runtime CI panel/data acceptance boundary; this does not certify Production or buyer-host telemetry. |
| 176 | 11 | CLOSED | Log aggregation redaction | PR #714 merged on main at ab0e4f0b5aeece6d8f2afc0d0e8a4da5621986a4; Loki + Promtail log aggregation with four pre-ingest redaction stages. Run 47580572274: validate-log-pipeline passed (4 redactions), Loki -verify-config passed, dashboard/compose gates passed. CI/repo scope, not buyer-host telemetry proof. |
| 177 | 11 | CLOSED | Distributed tracing | PR #711 merged on main; W3C trace context propagation and request lifecycle spans wired in server. Run 47580572274: tracing suite 10/10 passed. CI/repo scope. |
| 178 | 11 | CLOSED | Alertmanager path | PR #711 merged on main; Alertmanager routing/inhibition configuration. Run 47580572274: amtool check-config SUCCESS and promtool alert-rule tests SUCCESS. Delivery to a real operator channel is separately BLOCKED under item 179. |
| 179 | 11 | BLOCKED | Alerts to real channel | Prometheus/Alertmanager routing and verify-alert-delivery.js are present and validated in run 47580572274; a real destination URL plus operator confirmation of arrival is required. No genuine channel delivery evidence is present; do not count CI routing as external delivery. |
| 180 | 11 | CLOSED | DB/disk/latency/5xx alerts | PR #711 merged on main; DB/disk/latency/5xx Prometheus rules. Run 47580572274: promtool validated all four rule files and promtool test rules SUCCESS for firing/quiet cases. Rule behavior proven in CI; real alert-channel delivery remains item 179. |
| 181 | 11 | CLOSED | Backup stale/fail alerts | PR #714 merged on main; encrypted backup and scheduled wrapper publish verified backup success/failure state to OPSC_BACKUP_STATE_FILE; atomic ops-state writer and textfile exporter consume it. Run 47580572274: ops-state tests 9/9 passed; Prometheus rule/config tests passed. This proves repository integration/CI, not external offsite restore qualification. |
| 182 | 11 | CLOSED | Worker/DLQ/webhook alerts | PR #714 merged on main; webhook worker records heartbeat each loop; exporter reads heartbeat and real integration_outbox metrics. Run 47580572274: ops-state tests 9/9 passed and Prometheus rules validated/tested. Buyer production delivery and real-channel alerts are not claimed. |
| 183 | 11 | CLOSED | Cert/secret expiry monitoring | PR #714 merged on main; credential expiry inventory derives certificate notAfter and declared/rotation-policy expiry; unresolved entries remain explicit. Run 47580572274: credential-expiry inventory tests 6/6 passed; Prometheus config/rule tests passed. Unknown expiries are reported, never treated as healthy. |
| 184 | 11 | CLOSED | Telemetry retention | PR #711 + #714 merged on main; Prometheus 30-day retention, collector stale-instance pruning/retention and Loki 30-day retention. Run 47580572274: collector tests 12/12 passed including retention pruning/state restore; Loki config validation passed. |
| 185 | 11 | CLOSED | SLO/SLI error budgets | PR #711 merged on main; SLO/SLI definitions, error-budget arithmetic, recording rules and burn-rate alerts. Run 47580572274: SLO tests 5/5 passed and Prometheus rule tests SUCCESS. CI/repo scope. |
| 186 | 11 | CLOSED | Load/stress/chaos tests | Run 47579476983 @810ae2a02e: k6 baseline 90s@20 iters/s -> 1801 requests, error_rate=0, p95=0.9097s; chaos collector-outage alertFired+routed+recovered. Artifacts: observability-load-evidence, observability-chaos-evidence. |
| 187 | 11 | CLOSED | CPU/RAM/disk/conn under load | Run 47579476983: busy_cores=0.1015 under sustained 20 req/s, opscore_series=26 scraped, zero failed requests. |
| 188 | 11 | CLOSED | Recovery after outage observability | Run 47579476983: collector stopped -> OpScoreCollectorDown fired and reached Alertmanager -> restart -> target re-scraped up only after the restart instant -> alert cleared in 5s. |
| 189 | 11 | CLOSED | Ops security business dashboards | Run 48600105888 / job 149343610244 on source 1b39d812126cc2afff032635d0445a2e8916506a (ancestor of current main base 779a73741ec2232e74dbf0cfd916c1e6c7df0bcb): Grafana 11.3.0; Loki/PostgreSQL/Prometheus 3/3 healthy; dashboards 2/2 HTTP 200 PNG; PostgreSQL outbox query 4/4 statuses; panel acceptance 14/14, empty=0. Artifact 16428954752 (SHA-256 f9b0e54d6d8c29f8d4a5ea953ba5644579d4f48f945e9472b1ab0ca0b3de9bbc). Isolated CI runtime scope only; no Production/buyer-host claim. |
| 190 | 12 | OPEN | Regenerate final CycloneDX SBOM | CodeQL runs in CI; commercial claims remain NOT_ATTESTED |
| 191 | 12 | OPEN | License NOTICE attributions | CodeQL runs in CI; commercial claims remain NOT_ATTESTED |
| 192 | 12 | OPEN | SBOM != legal clearance | CodeQL runs in CI; commercial claims remain NOT_ATTESTED |
| 193 | 12 | OPEN | Components without license expression | CodeQL runs in CI; commercial claims remain NOT_ATTESTED |
| 194 | 12 | OPEN | Commercial license review maps fonts | CodeQL runs in CI; commercial claims remain NOT_ATTESTED |
| 195 | 12 | OPEN | Dep + container vuln scan | CodeQL runs in CI; commercial claims remain NOT_ATTESTED |
| 196 | 12 | PARTIAL | CodeQL secret SAST DAST | PARTIAL — CodeQL success on main (e.g. 48506824858); secret scanning in CI; commercial SAST/DAST attestation NOT claimed \| main@99f0b6e4e50e \| verified=2026-12-10T13:11:51Z — close/items-29-evidence-20261210 — live-readonly-review=docs/baseline/closure/ITEMS_10_PARTIAL_LIVE_READONLY_EVIDENCE_2026-12-10.md: CodeQL passed on PR #834 (JS/TS, Python, Actions); PR #825 CodeQL FAILED; authoritative clean alert disposition and independent DAST/SAST remain outstanding. |
| 197 | 12 | OPEN | Signed artifacts provenance | CodeQL runs in CI; commercial claims remain NOT_ATTESTED |
| 198 | 12 | OPEN | Review #559 attestation key | CodeQL runs in CI; commercial claims remain NOT_ATTESTED |
| 199 | 12 | OPEN | Commit→build→artifact→deploy chain | CodeQL runs in CI; commercial claims remain NOT_ATTESTED |
| 200 | 12 | OPEN | Fresh release manifest | CodeQL runs in CI; commercial claims remain NOT_ATTESTED |
| 201 | 12 | OPEN | Reproducible/verifiable builds | CodeQL runs in CI; commercial claims remain NOT_ATTESTED |
| 202 | 12 | OPEN | Download package verify signatures | CodeQL runs in CI; commercial claims remain NOT_ATTESTED |
| 203 | 12 | OPEN | Release support policy | CodeQL runs in CI; commercial claims remain NOT_ATTESTED |
| 204 | 12 | CLOSED | Remove unproven certified claims | CLOSED — commercial docs (COMMERCIAL_CLOSEOUT_FINAL, PRODUCT_POSITIONING, BUYER_FINAL_VERIFICATION, i18n README) explicitly forbid ISO/SOC2/PCI/certified claims without third-party evidence \| main@99f0b6e4e50e \| verified=2026-12-10T13:11:51Z — close/items-29-evidence-20261210 |
| 205 | 13 | BLOCKED | Neon preview acceptance final commit | EXTERNAL: Neon preview acceptance live run requires NEON_ORG_ID + successful project/branch inventory — Team5 #710+#713+#follow-up; CLOSED means CLOSED-IN-REPO unless noted EXTERNAL/OPERATIONAL/COMMERCIAL in evidence |
| 206 | 13 | BLOCKED | Neon PITR if in hosted scope | EXTERNAL: Neon PITR operational proof on buyer/hosted plan window — Team5 #710+#713+#follow-up; CLOSED means CLOSED-IN-REPO unless noted EXTERNAL/OPERATIONAL/COMMERCIAL in evidence |
| 207 | 13 | CLOSED | Neon branch protection limits | IN-REPO: protect-production-neon-branch + prune denylist + live ruleset/env evidence #710/#713; OPERATIONAL Neon branch flags still need NEON_ORG_ID — Team5 #710+#713+#follow-up; CLOSED means CLOSED-IN-REPO unless noted EXTERNAL/OPERATIONAL/COMMERCIAL in evidence |
| 208 | 13 | CLOSED | Compensating controls without protected branches | IN-REPO: compensating controls doc + ruleset active bypass=[] evidence #710/#713 — Team5 #710+#713+#follow-up; CLOSED means CLOSED-IN-REPO unless noted EXTERNAL/OPERATIONAL/COMMERCIAL in evidence |
| 209 | 13 | CLOSED | Vercel domain↔commit binding | IN-REPO: vercel-deploy identity contracts + live Vercel project/deployments snapshot (commit may lag domain binding OPERATIONAL) — Team5 #710+#713+#follow-up; CLOSED means CLOSED-IN-REPO unless noted EXTERNAL/OPERATIONAL/COMMERCIAL in evidence |
| 210 | 13 | CLOSED | Vercel env sensitive flags | IN-REPO: env key-name inventory + production environment protection rules on GitHub — Team5 #710+#713+#follow-up; CLOSED means CLOSED-IN-REPO unless noted EXTERNAL/OPERATIONAL/COMMERCIAL in evidence |
| 211 | 13 | CLOSED | GitHub rulesets required checks | IN-REPO+OPERATIONAL read: protect-main active required checks verify/vercel-contract-verify/isolated-postgres-rls-and-http-acceptance — Team5 #710+#713+#follow-up; CLOSED means CLOSED-IN-REPO unless noted EXTERNAL/OPERATIONAL/COMMERCIAL in evidence |
| 212 | 13 | CLOSED | Production env approval policies | IN-REPO: production environment required_reviewers + workflow_dispatch authorize string — Team5 #710+#713+#follow-up; CLOSED means CLOSED-IN-REPO unless noted EXTERNAL/OPERATIONAL/COMMERCIAL in evidence |
| 213 | 13 | CLOSED | OPSC_PRODUCTION_AUTODEPLOY risks | IN-REPO: AUTODEPLOY flag gate + production-hold module tests — Team5 #710+#713+#follow-up; CLOSED means CLOSED-IN-REPO unless noted EXTERNAL/OPERATIONAL/COMMERCIAL in evidence |
| 214 | 13 | CLOSED | Preview cannot mutate production | IN-REPO: preview workflows matrix excludes production-neon environment — Team5 #710+#713+#follow-up; CLOSED means CLOSED-IN-REPO unless noted EXTERNAL/OPERATIONAL/COMMERCIAL in evidence |
| 215 | 13 | CLOSED | Production needs approval gate | IN-REPO: I_AUTHORIZE_PRODUCTION_DEPLOYMENT gate — Team5 #710+#713+#follow-up; CLOSED means CLOSED-IN-REPO unless noted EXTERNAL/OPERATIONAL/COMMERCIAL in evidence |
| 216 | 13 | CLOSED | Minimize token scopes | IN-REPO: full workflow permissions matrix — no write-all across all workflows — Team5 #710+#713+#follow-up; CLOSED means CLOSED-IN-REPO unless noted EXTERNAL/OPERATIONAL/COMMERCIAL in evidence |
| 217 | 13 | CLOSED | Webhooks OIDC env secrets branch protection | IN-REPO: production-neon/admin-cleanup environment pins on mutation workflows — Team5 #710+#713+#follow-up; CLOSED means CLOSED-IN-REPO unless noted EXTERNAL/OPERATIONAL/COMMERCIAL in evidence |
| 218 | 13 | CLOSED | All CI on final tip no critical skips | IN-REPO: deploy path contract without continue-on-error on verify chain — Team5 #710+#713+#follow-up; CLOSED means CLOSED-IN-REPO unless noted EXTERNAL/OPERATIONAL/COMMERCIAL in evidence |
| 219 | 13 | CLOSED | Separate hosted vs self-hosted evidence | IN-REPO: HOSTED_VS_SELF_HOSTED_EVIDENCE.md — Team5 #710+#713+#follow-up; CLOSED means CLOSED-IN-REPO unless noted EXTERNAL/OPERATIONAL/COMMERCIAL in evidence |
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
| 231 | 14 | PARTIAL | Independent security code review | PARTIAL — in-repo red-team 2026-11-30; independent external security review still required \| main@99f0b6e4e50e \| verified=2026-12-10T13:11:51Z — close/items-29-evidence-20261210 — live-readonly-review=docs/baseline/closure/ITEMS_10_PARTIAL_LIVE_READONLY_EVIDENCE_2026-12-10.md: Internal red-team evidence only; no independent external security review or signed report. |
| 232 | 14 | BLOCKED | Buyer env acceptance | EXTERNAL: buyer environment acceptance — Team5 #710+#713+#follow-up; CLOSED means CLOSED-IN-REPO unless noted EXTERNAL/OPERATIONAL/COMMERCIAL in evidence |
| 233 | 14 | PARTIAL | Customer-perspective install upgrade restore | PARTIAL — install/upgrade/restore docs + self-hosted scripts on main; buyer-site operational run external \| main@99f0b6e4e50e \| verified=2026-12-10T13:11:51Z — close/items-29-evidence-20261210 — live-readonly-review=docs/baseline/closure/ITEMS_10_PARTIAL_LIVE_READONLY_EVIDENCE_2026-12-10.md: Self-hosted Compose CI passed; Vercel project live=false and no production deployment for current main; buyer-hosted install/upgrade/restore remains outstanding. |
| 234 | 14 | PARTIAL | Core business flows E2E | PARTIAL — E2E boundary docs/tests in CI; commercial device E2E external \| main@99f0b6e4e50e \| verified=2026-12-10T13:11:51Z — close/items-29-evidence-20261210 — live-readonly-review=docs/baseline/closure/ITEMS_10_PARTIAL_LIVE_READONLY_EVIDENCE_2026-12-10.md: CI E2E/contract checks passed; no current-main production deployment or full customer/device flow acceptance. |
| 235 | 14 | BLOCKED | Hardware min/recommended measured | EXTERNAL: hardware measurement — Team5 #710+#713+#follow-up; CLOSED means CLOSED-IN-REPO unless noted EXTERNAL/OPERATIONAL/COMMERCIAL in evidence |
| 236 | 14 | CLOSED | Install ops admin recovery guides | IN-REPO: INSTALL_OPS_ADMIN_RECOVERY.md — Team5 #710+#713+#follow-up; CLOSED means CLOSED-IN-REPO unless noted EXTERNAL/OPERATIONAL/COMMERCIAL in evidence |
| 237 | 14 | CLOSED | Security secrets incident guides | IN-REPO: SECURITY_SECRETS_INCIDENT.md — Team5 #710+#713+#follow-up; CLOSED means CLOSED-IN-REPO unless noted EXTERNAL/OPERATIONAL/COMMERCIAL in evidence |
| 238 | 14 | CLOSED | Support matrix SLA if offered | IN-REPO product decision: no SLA claimed in repository — Team5 #710+#713+#follow-up; CLOSED means CLOSED-IN-REPO unless noted EXTERNAL/OPERATIONAL/COMMERCIAL in evidence |
| 239 | 14 | CLOSED | Known limitations residual risks list | IN-REPO: KNOWN_LIMITATIONS_AND_RESIDUAL_RISKS.md — Team5 #710+#713+#follow-up; CLOSED means CLOSED-IN-REPO unless noted EXTERNAL/OPERATIONAL/COMMERCIAL in evidence |
| 240 | 14 | CLOSED | Buyer evidence package tied to commit | IN-REPO: buyer-evidence-package.js v2 commit-bound + CI run fields — Team5 #710+#713+#follow-up; CLOSED means CLOSED-IN-REPO unless noted EXTERNAL/OPERATIONAL/COMMERCIAL in evidence |
| 241 | 14 | PARTIAL | Package received == tested package | PARTIAL — verify-buyer-evidence-package.js + tamper tests in-repo; buyer-held key + delivery-chain proof external \| main@99f0b6e4e50e \| verified=2026-12-10T13:11:51Z — close/items-29-evidence-20261210 — live-readonly-review=docs/baseline/closure/ITEMS_10_PARTIAL_LIVE_READONLY_EVIDENCE_2026-12-10.md: In-repo verifier/tamper tests exist; buyer-held key, signed receipt and independent delivery-chain proof remain outstanding. |
| 242 | 14 | BLOCKED | Final independent review not CI-only | EXTERNAL: final independent human review not CI-only — Team5 #710+#713+#follow-up; CLOSED means CLOSED-IN-REPO unless noted EXTERNAL/OPERATIONAL/COMMERCIAL in evidence |

## Next executable batches (order)

1. Continue tenant isolation and PostgreSQL adversarial coverage (Section 2).
2. Complete buyer-host backup/restore and off-site recovery qualification (Sections 4-5).
3. Close Section 6 item 111 with runtime cache, retention and audit evidence.
4. Complete mobile and storage product acceptance (Sections 7-8).
5. Complete webhook hardening, white-label isolation, observability, legal/SBOM review, deployment governance and buyer acceptance (Sections 9-14).

**Do not announce final closure until CLOSED covers all P0/P1 and buyer acceptance evidence exists.**

## Section 11 observability — reconciled on main 593e6a175d7e

Items 172–178 and 180–188 are CLOSED at the repository/CI acceptance boundary after PRs #711, #714 and #719 merged to main. PR #714's Observability Gate run 47580572274 proved collector, SLO, tracing, ops-state and credential-expiry tests; PR #719 runtime run 47608676092 proved the canonical outbox query returns all four status categories, the dashboards render 2/2, load/resource checks pass, and collector-outage alerts route and recover in 20 seconds.

- Item 179 remains BLOCKED until the operator supplies a real alert-channel destination and confirms delivery.
- Item 189 is now CLOSED at the repository/isolated-runtime CI boundary. Run 48600105888 used Grafana 11.3.0, verified 3/3 data sources, rendered both dashboards, queried all four outbox states, and passed all 14 non-empty panel checks. Artifact 16428954752 preserves the two PNGs and JSON evidence. This does not prove Production or buyer-host runtime.

This is repository/CI closure, not buyer-host or production certification.

## Section 5 (82-100) - CLOSED 2026-12-05

See `docs/ops/SECTION5_SELF_HOSTED_CLOSURE_2026-12-05.md`. Root cause: missing `OPSC_BACKUP_ENCRYPTION_KEY` in the compose CI env (run 47523879623).

## Section 6 (101-112) - RECONCILED 2026-12-05

See `docs/baseline/closure/SECTION_6_GIS_EVIDENCE_RECONCILIATION_2026-12-05.md`. 11/12 CLOSED on head `4dd8fe6`; item 111 PARTIAL by execution gap.

## Section 6 residual / 7 residual / 8 storage — 2026-12-05

See `docs/ops/SECTION_6_7_8_CLOSURE_2026-12-05.md`. Item 111 remains PARTIAL; runtime cache isolation, coordinate-retention behavior and per-access audit evidence remain outstanding. Section 7 engineering residuals CLOSED; 125–130 remain EXTERNAL device/signing. Section 8 132–143 CLOSED at implemented storage boundary.

## Section 8 operational closure 2026-12-05

Items 132–143 CLOSED with `backend/test/section8_storage_operational.test.js`, legal hold, PE/ELF gate. Live S3 bucket qualification and full AV remain EXTERNAL.

## Team5 ledger rebind 2026-12-06

CLOSED on Team5-assigned rows means **CLOSED-IN-REPO** (code/docs/contracts/live API snapshot in repo). EXTERNAL/OPERATIONAL/COMMERCIAL remain explicit in evidence strings. Sources: PR #710, #713, and follow-up evidence refresh.


## Sections 4/5/13 measurement - 2026-12-10

main SHA: a4ecd9a4551dd9fd61662ec81c1bfdd96834ebf5 (measured 2026-12-10T07:58:47Z). Evidence head: 922c5f4180 (PR #796).

- Items 61, 62, 63: BLOCKED -> PARTIAL. Evidence: run 48105912307 (Docker paired restore, rollback, real systemd acceptance, isolated environment). No item moved to CLOSED.
- Authoritative totals after this change: CLOSED 77, PARTIAL 29, OPEN 64, BLOCKED 72 (total 242).
- Remaining blockers: 32 section-4 items need an authorized B2 cycle or RPO/RTO measurement; 19 section-5 items need a real host or self-hosted runner (registered runners = 0); 2 section-13 items need a Neon API credential.
- Full matrix: docs/baseline/closure/sections-4-5-13/OPSCORE_SECTIONS_4_5_13_EVIDENCE_MATRIX.md
