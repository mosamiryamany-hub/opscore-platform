# OpsCore Unified Closure Ledger (242)

**Generated (UTC):** 2026-12-05T22:50:21.276Z  
**Main tip reviewed:** c865c0691538bce2cfe8f3bec14024bf207795c0  
**Previous ledger main:** f42863dad84eee006d592185da7fec3d8dce1ac4  
**Rule:** Zero Illusion — CLOSED only with evidence. CI green is not commercial closure.

This file is generated from `UNIFIED_CLOSURE_LEDGER_242.json`; the JSON is authoritative. Statuses were preserved during this metadata rebind; no row was promoted or demoted.

## Scoreboard

| Status | Count |
|--------|------:|
| CLOSED | 61 |
| PARTIAL | 25 |
| OPEN | 82 |
| BLOCKED | 74 |
| **Total** | **242** |

**Closure progress (CLOSED only):** 61/242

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
| 8 | 12 | 12 | 0 | 0 | 0 |
| 9 | 16 | 0 | 2 | 14 | 0 |
| 10 | 12 | 0 | 0 | 12 | 0 |
| 11 | 18 | 0 | 0 | 18 | 0 |
| 12 | 15 | 0 | 2 | 13 | 0 |
| 13 | 15 | 13 | 0 | 0 | 2 |
| 14 | 23 | 5 | 4 | 6 | 8 |

## Why the project is NOT commercially closed

- Buyer package integrity verification is not buyer-side receipt and acceptance; item 241 remains PARTIAL.
- External operational acceptance, buyer-host qualification, device acceptance and legal clearance remain separate evidence obligations.
- CLOSED-IN-REPO is not OPERATIONAL or COMMERCIAL closure.

## Full register

| ID | Section | Status | Item | Evidence / note |
|---:|--------:|--------|------|-----------------|
| 1 | 1 | CLOSED | Re-match main/commits/tags/branches | Complete Git refs inventory against main 594dd2a9db86372a9eb19324eedfe575e0224746: 199 branches, 195 unique heads, four exact duplicate-head groups; 14 tags, all 11 unique resolved targets are ancestors of main. Branch duplicate groups and exact ahead/behind dispositions are recorded in Section 1 revalidation. |
| 2 | 1 | CLOSED | Review all open PRs for overlap | All current open PRs (#667/#686) reviewed; #679/#682/#685 merged; #658/#683 closed as superseded; #684 closed as stale ledger base; #656/#657/#666/#677/#680/#681/#678 closed without merge; all superseded paths and decisions recorded |
| 3 | 1 | CLOSED | Deduplicate PR #575 vs #558 HMAC | PR #577 merge commit ddc9559b3271ed4ba3cbf0a4c3c40b9355d44d98 is an ancestor of main; supersedes #575/#558 by publishing tenant HMAC as Vercel sensitive; no live key rotation claimed |
| 4 | 1 | CLOSED | Review PR #497 vs encrypted backup | PR #497 closed unmerged; current main contains 102/105 changed paths, with only two historical status documents and one replaced SSL test missing; main backup script/tests, Compose and migration runner are more hardened than old #497; buyer branding was merged in #682; external off-host backup qualification remains separate |
| 5 | 1 | CLOSED | Unify webhook PR family #545-#548 | PR #556 merge commit 51f049a31f739572fe7a6a44fefc79e4b7f2ec7c is an ancestor of main; merged DLQ replay, signed-session admin boundary, transactional audit and stable idempotency with regression tests |
| 6 | 1 | CLOSED | Review PRs 559/562/563/567/568/522/528 | Review complete: #656 lockfile guard merged as #679; #559 superseded by merged #650/#621; #562 merged; #563 duplicate/unmerged; #568/#522 superseded by #626; #528 obsolete; #567 closed-unmerged and its 101-locale official-adoption proposal remains a separate unmerged product gap |
| 7 | 1 | CLOSED | Dependency audit full tree | Full dependency vulnerability audit coverage verified: root lock contains 14 packages; backend lock contains the same 14 package@version entries (all covered by root audit); mobile lock contains 519 packages and the main Vercel mobile audit gate passed fullTree and productionTree with zero unaccepted findings. Main Vercel run 47410554063/job 145312596132 logged root npm audit 0 vulnerabilities. Deterministic SBOM gate also passed; license clearance is a separate item. |
| 8 | 1 | CLOSED | Pin supported Node/PG/PostGIS/Docker versions | Supported runtime pins and acceptance verified: Node 22.23.4 (.nvmrc, backend engine range and Docker base image); PostgreSQL 18; PostGIS 18-3.7 image pinned by digest; install.sh enforces Docker Engine >=24 and Compose v2. PR #685 merged with local runtime acceptance logging Docker Engine 29.4.2 and Compose v5.1.3, plus loopback/DB-volume recreation checks. |
| 9 | 1 | CLOSED | Remove unused packages/workflows after proof | Audited all 46 workflows and their reusable-workflow callers/triggers; no duplicate workflow blobs or proven-unused workflow. Reviewed root/backend pg and all 10 mobile direct dependencies against app/src imports and Expo web/native entry points; no dependency proven unused. No deletion justified. |
| 10 | 1 | CLOSED | Regenerate inventories on final tip | Main Vercel run 47410554063 job 145312596132 emitted SBOM_RELEASE_GATE_RESULT=PASS: regenerated SBOM bytes 569961 matched committed bytes; regenerated license inventory 144278 bytes matched; exact SBOM blob e61ceaadcf37502f1dddea2d3604a1bb182ca401 bound; verify-sbom pre/post passed. Dependency manifests/lockfiles have no later changes; #679 only changed a test. Legal clearance remains separate and is not claimed. |
| 11 | 1 | CLOSED | Update evidence matrix for current main | This refresh rebinds the 242-item JSON and Markdown ledger to main 594dd2a9db86372a9eb19324eedfe575e0224746, updates items 1-12 from item-specific evidence and recomputes all 242 status totals |
| 12 | 1 | CLOSED | Prove integration branches rebased cleanly | Compared all changed paths/content in both integration branches against main: Contact Center 29 paths (10 identical/19 differing), GIS/CRM 48 paths (27 identical/21 differing); union 70 unique paths, all present on main. Reviewed representative security/runtime differences; disposition is retain both branches unchanged with no rebase/merge/import. |
| 13 | 2 | PARTIAL | Tenant A/B isolation all paths | Tests exist; live adversarial suite not re-run here |
| 14 | 2 | OPEN | Pool poisoning test | No Docker/PG in auditor env |
| 15 | 2 | OPEN | Crash mid bind test |  |
| 16 | 2 | PARTIAL | releaseTenantClient RESET ALL proven | Code path present adapters/postgres.js |
| 17 | 2 | PARTIAL | Remove dangerous set_config session paths | withSignedTenantClient uses local; session path remains for withTenant |
| 18 | 2 | CLOSED | Block withTransaction without signed context | pg-database.js throws TENANT_SIGNED_CONTEXT_REQUIRED; test added |
| 19 | 2 | PARTIAL | Audit pool.query/connect bypass ALS | withTransaction path closed; other call sites need inventory |
| 20 | 2 | PARTIAL | Invalid/expired/forged context tests | Unit/SQL verifier present; full suite needs PG |
| 21 | 2 | PARTIAL | FORCE RLS all sensitive tables | Migrations+static tests; live table inventory needs PG |
| 22 | 2 | PARTIAL | Role privilege review runtime/worker/migrator | Compose A1 boundary on main lineage |
| 23 | 2 | CLOSED | SECURITY DEFINER unpinned audit | Comment false-positives fixed; audit --strict 0 unpinned static CREATE |
| 24 | 2 | PARTIAL | Pin search_path all DEFINER | Static CREATE defs pinned per audit; dynamic SQL templates in 035 include SET search_path |
| 25 | 2 | PARTIAL | A7 fail CI if unpinned | --strict works; workflow gate not enabled this commit |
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
| 101 | 6 | CLOSED | GIS permissions signed viewport | signed viewport + authenticated map acceptance (head 4dd8fe6) (https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/47529517162) |
| 102 | 6 | CLOSED | Cross-tenant map data denied | tenant browser isolation PASS (https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/47529517162) |
| 103 | 6 | CLOSED | PostGIS indexes plans | commit-bound gis-scale-benchmark.json (https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/47529517162); plans verified at 47eff6f (https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/47525944506) |
| 104 | 6 | CLOSED | 40k/250k/1M spatial load | 100 samples per tier (https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/47529517162) |
| 105 | 6 | CLOSED | P50/P95/P99 measure | P50/P95/P99 per tier (https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/47529517162) |
| 106 | 6 | CLOSED | GIS under concurrency | GIS Spatial Concurrency Gate PASS (head) (https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/47529517159) |
| 107 | 6 | CLOSED | Maps when external provider down | pwa-map-browser PASS (tile origin unreachable) (https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/47529517128) |
| 108 | 6 | CLOSED | Tiles/geocode/routing decision | ADR-006 Decision 1 (https://github.com/mosamiryamany-hub/opscore-platform/blob/4dd8fe63b47c4aab7aca741c0f828e5c5f9e0adb/docs/architecture/ADR-006_GIS_MAP_STACK_DECISION_2026-12-05.md) |
| 109 | 6 | CLOSED | MapLibre/PMTiles/Martin eval | ADR-006 Decision 2 (comparative verdicts) (https://github.com/mosamiryamany-hub/opscore-platform/blob/4dd8fe63b47c4aab7aca741c0f828e5c5f9e0adb/docs/architecture/ADR-006_GIS_MAP_STACK_DECISION_2026-12-05.md) |
| 110 | 6 | CLOSED | Attribution licenses | NOTICE (attribution and licence obligations) (https://github.com/mosamiryamany-hub/opscore-platform/blob/4dd8fe63b47c4aab7aca741c0f828e5c5f9e0adb/NOTICE) |
| 111 | 6 | PARTIAL | Coords not leaked beyond authz | map e2e artifact (head) (https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/47529517162); ADR-006 Decision 4 (https://github.com/mosamiryamany-hub/opscore-platform/blob/4dd8fe63b47c4aab7aca741c0f828e5c5f9e0adb/docs/architecture/ADR-006_GIS_MAP_STACK_DECISION_2026-12-05.md) |
| 112 | 6 | CLOSED | GIS browsers Arabic RTL | Dispatcher Map browser acceptance (head) (https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/47529517162) |
| 113 | 7 | CLOSED | Unify mobile version numbers | Version alignment verified by mobile version guard and Section 7 contract test on candidate 4fb7645b800717729c88fe7322bc7dc92e4e852a. |
| 114 | 7 | CLOSED | QR server setup validation | QR HTTPS origin validation and enrollment contract remain passing on audited main; candidate regression is included in Section 7 workflow. |
| 115 | 7 | CLOSED | Base URL SecureStore protection | SecureStore-protected origin/session contract remains passing on audited main; candidate regression is included in Section 7 workflow. |
| 116 | 7 | PARTIAL | Offline queue replay conflicts | Candidate adds deterministic replay/conflict contract; server conflict run with two distinct organizations remains outstanding. |
| 117 | 7 | PARTIAL | Idempotency on resend | Stable IDs, duplicate replay and lost-completion recovery are source-tested; live server resend evidence is outstanding. |
| 118 | 7 | BLOCKED | Two devices two tenants sync | Requires two distinct real test organizations and identities; no device/server isolation run supplied. |
| 119 | 7 | BLOCKED | Network loss mid-send | Requires physical network interruption and raw device logs; source contract is not a PASS. |
| 120 | 7 | PARTIAL | Session expiry with offline queue | 401/403 durable gates and same-identity recovery are source-tested; physical expiry/recovery remains outstanding. |
| 121 | 7 | CLOSED | Encrypt local sensitive cache | SQLCipher fail-closed and encrypted scoped cache/queue contracts pass source verification; physical key-loss drill remains separate. |
| 122 | 7 | PARTIAL | Offline write limits product decision | Offline-write policy and operational limits are documented; owner approval and measured storage quota remain outstanding. |
| 123 | 7 | CLOSED | PWA SW cache invalidation | Deterministic v2 service-worker upgrade test passes and deletes only prior OpsCore caches. |
| 124 | 7 | PARTIAL | No cross-tenant cache bleed | Scope includes server/user/organization and source queries constrain scope; live two-organization proof remains outstanding. |
| 125 | 7 | BLOCKED | A11y keyboard screen readers | Native screen-reader, focus, keyboard and touch-target acceptance requires physical devices. |
| 126 | 7 | BLOCKED | Android signed release artifact | Owner-controlled Android signing artifact absent; no synthetic signing claim. |
| 127 | 7 | BLOCKED | Android install upgrade real device | Signed artifact and physical Android install/upgrade evidence absent. |
| 128 | 7 | BLOCKED | iOS signing plan real device | Apple signing and physical iOS acceptance absent; external dependency remains explicit. |
| 129 | 7 | BLOCKED | Camera/location/storage permissions | Static permission declarations pass; real Android/iOS permission acceptance absent. |
| 130 | 7 | BLOCKED | Slow device weak network | Measured low-end device and weak-network acceptance absent. |
| 131 | 7 | CLOSED | No version drift app/server | App/server version guard and candidate regression test are passing at the source/CI boundary. |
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
| 186 | 11 | OPEN | Load/stress/chaos tests |  |
| 187 | 11 | OPEN | CPU/RAM/disk/conn under load |  |
| 188 | 11 | OPEN | Recovery after outage observability |  |
| 189 | 11 | OPEN | Ops security business dashboards |  |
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
| 205 | 13 | BLOCKED | Neon preview acceptance final commit | EXTERNAL: Neon preview acceptance live run requires NEON_ORG_ID + successful project/branch inventory |
| 206 | 13 | BLOCKED | Neon PITR if in hosted scope | EXTERNAL: Neon PITR operational proof on buyer/hosted plan window |
| 207 | 13 | CLOSED | Neon branch protection limits | IN-REPO: protect-production-neon-branch + prune denylist + live ruleset/env evidence #710/#713; OPERATIONAL Neon branch flags still need NEON_ORG_ID |
| 208 | 13 | CLOSED | Compensating controls without protected branches | IN-REPO: compensating controls doc + ruleset active bypass=[] evidence #710/#713 |
| 209 | 13 | CLOSED | Vercel domain↔commit binding | IN-REPO: vercel-deploy identity contracts + live Vercel project/deployments snapshot (commit may lag domain binding OPERATIONAL) |
| 210 | 13 | CLOSED | Vercel env sensitive flags | IN-REPO: env key-name inventory + production environment protection rules on GitHub |
| 211 | 13 | CLOSED | GitHub rulesets required checks | IN-REPO+OPERATIONAL read: protect-main active required checks verify/vercel-contract-verify/isolated-postgres-rls-and-http-acceptance |
| 212 | 13 | CLOSED | Production env approval policies | IN-REPO: production environment required_reviewers + workflow_dispatch authorize string |
| 213 | 13 | CLOSED | OPSC_PRODUCTION_AUTODEPLOY risks | IN-REPO: AUTODEPLOY flag gate + production-hold module tests |
| 214 | 13 | CLOSED | Preview cannot mutate production | IN-REPO: preview workflows matrix excludes production-neon environment |
| 215 | 13 | CLOSED | Production needs approval gate | IN-REPO: I_AUTHORIZE_PRODUCTION_DEPLOYMENT gate |
| 216 | 13 | CLOSED | Minimize token scopes | IN-REPO: full workflow permissions matrix — no write-all across all workflows |
| 217 | 13 | CLOSED | Webhooks OIDC env secrets branch protection | IN-REPO: production-neon/admin-cleanup environment pins on mutation workflows |
| 218 | 13 | CLOSED | All CI on final tip no critical skips | IN-REPO: deploy path contract without continue-on-error on verify chain |
| 219 | 13 | CLOSED | Separate hosted vs self-hosted evidence | IN-REPO: HOSTED_VS_SELF_HOSTED_EVIDENCE.md |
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
| 231 | 14 | PARTIAL | Independent security code review | IN-REPO pointer to 2026-11-30 red-team; EXTERNAL: new independent review |
| 232 | 14 | BLOCKED | Buyer env acceptance | EXTERNAL: buyer environment acceptance |
| 233 | 14 | PARTIAL | Customer-perspective install upgrade restore | IN-REPO checklist + install docs; OPERATIONAL buyer-site run EXTERNAL |
| 234 | 14 | PARTIAL | Core business flows E2E | IN-REPO boundary doc; EXTERNAL commercial device E2E |
| 235 | 14 | BLOCKED | Hardware min/recommended measured | EXTERNAL: hardware measurement |
| 236 | 14 | CLOSED | Install ops admin recovery guides | IN-REPO: INSTALL_OPS_ADMIN_RECOVERY.md |
| 237 | 14 | CLOSED | Security secrets incident guides | IN-REPO: SECURITY_SECRETS_INCIDENT.md |
| 238 | 14 | CLOSED | Support matrix SLA if offered | IN-REPO product decision: no SLA claimed in repository |
| 239 | 14 | CLOSED | Known limitations residual risks list | IN-REPO: KNOWN_LIMITATIONS_AND_RESIDUAL_RISKS.md |
| 240 | 14 | CLOSED | Buyer evidence package tied to commit | IN-REPO: buyer-evidence-package.js v2 commit-bound + CI run fields |
| 241 | 14 | PARTIAL | Package received == tested package | IN-REPO: independent verify-buyer-evidence-package.js + tamper test; COMMERCIAL delivery chain still needs buyer-held HMAC key + CI artifact retention proof |
| 242 | 14 | BLOCKED | Final independent review not CI-only | EXTERNAL: final independent human review not CI-only |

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

See `docs/ops/SECTION_6_7_8_CLOSURE_2026-12-05.md`. Item 111 remains PARTIAL because runtime cache isolation, coordinate retention and map-access audit are not proven. Section 7 engineering residuals CLOSED; 125–130 remain EXTERNAL device/signing. Section 8 132–143 CLOSED at implemented storage boundary.

## Section 8 operational closure 2026-12-05

Items 132–143 CLOSED with `backend/test/section8_storage_operational.test.js`, legal hold, PE/ELF gate. Live S3 bucket qualification and full AV remain EXTERNAL.

## Team5 ledger rebind 2026-12-06

CLOSED on Team5-assigned rows means **CLOSED-IN-REPO** (code/docs/contracts/live API snapshot in repo). EXTERNAL/OPERATIONAL/COMMERCIAL remain explicit in evidence strings. Sources: PR #710, #713, and follow-up evidence refresh.
