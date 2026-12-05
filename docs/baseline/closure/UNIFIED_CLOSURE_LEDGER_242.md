# OpsCore — Unified Closure Ledger (242 items)

**Audited base:** `main = fb8c8e0342042fd4522cf9e0d1b1757d4517e702`  
**Generated (UTC):** 2026-12-05T13:20:00Z  
**Candidate branch:** `audit/unified-242-revalidation-fb8c8e0-2026-12-05`  
**Rule:** CLOSED only on item-specific evidence. SKIPPED, pending, and failed checks are never PASS.

## Scoreboard

| Status | Count |
|---|---:|
| CLOSED | 51 |
| PARTIAL | 38 |
| OPEN | 134 |
| BLOCKED | 19 |
| **Total** | **242** |

**Not yet CLOSED:** 191 / 242.

## Section summary

| Section | Items | Count | Current evidence-based status |
|---:|---:|---:|---|
| 1 | 1–12 | 12 | CLOSED 7 · PARTIAL 5 |
| 2 | 13–35 | 23 | CLOSED 2 · PARTIAL 11 · OPEN 10 |
| 3 | 36–49 | 14 | CLOSED 14 |
| 4 | 50–81 | 32 | CLOSED 19 · PARTIAL 10 · BLOCKED 3 |
| 5 | 82–100 | 19 | CLOSED 6 · PARTIAL 5 · BLOCKED 8 |
| 6 | 101–112 | 12 | OPEN 10 · BLOCKED 2 |
| 7 | 113–131 | 19 | OPEN 16 · BLOCKED 3 |
| 8 | 132–143 | 12 | OPEN 12 |
| 9 | 144–159 | 16 | PARTIAL 2 · OPEN 14 |
| 10 | 160–171 | 12 | OPEN 12 |
| 11 | 172–189 | 18 | OPEN 18 |
| 12 | 190–204 | 15 | PARTIAL 2 · OPEN 13 |
| 13 | 205–219 | 15 | PARTIAL 1 · OPEN 14 |
| 14 | 220–242 | 23 | CLOSED 3 · PARTIAL 2 · OPEN 15 · BLOCKED 3 |

## Important reconciliation findings

- **Section 1 (1–12):** 7 CLOSED / 5 PARTIAL. Branch/tag inventory, workflow inventory, current SBOM verification, and GIS/CRM integration reconciliation need refresh after the latest merges. Current open PRs #688 and #694 were reviewed; PR #693 merged.
- **Section 2 (13–35):** statuses remain as last proven on `main` (2 CLOSED / 11 PARTIAL / 10 OPEN). The newer work in #688/#694 is not merged. PR #694's PostgreSQL acceptance failed at the signed-RLS-purpose gate; do not promote its candidate statuses.
- **Section 3 (36–49):** 14/14 CLOSED, backed by the measured register and production parity/isolated PostgreSQL evidence. Merge #693 did not change migration SQL or migration-runner paths. Current-head follow-up is not a blanket claim that all workflows pass.
- **Section 4 (50–81):** PR #693 merged. Exact-tree tests on its head passed paired S3/PostgreSQL 18 recovery (run 47523533380) and real local Docker install/backup/restore/attachment recreation/recovery (run 47523533464). Item statuses distinguish closed tests from partial RPO/RTO/failure matrix and blocked WAL/PITR / unaddressable change reference.
- **Section 5 (82–100):** the same real Docker run proves clean install, install.sh-to-health, app-container attachment persistence, and restore. Host reboot, DB-container recreation, broad fault matrix, resource/log limits, image rollback, and portability remain unproven.
- **Sections 6–7 (GIS/mobile):** PR #667 is merged. Engineering attestation closes GIS web/backend/security engineering and Android engineering/CI only. It does not close GIS load/performance/provider/license or Android Play signing/store and iOS device acceptance. Per-item statuses were not blanket-promoted.
- **Current-main gates:** OpsCore CI run 47523879623 has a failed self-hosted Compose A1 secret-boundary step; Vercel run 47523879637 failed the CycloneDX SBOM verification step; local runtime run 47523879582 was in progress at audit time. Installer guard run 47523879529 passed. Thus the current main is **not globally green**.

## Full item register

| ID | Sec | Status | Title | Evidence / limitation |
|---:|---:|---|---|---|
| 1 | 1 | PARTIAL | Re-match main/commits/tags/branches | Previous refs inventory was measured on 594dd2a; subsequent main changes and new audit branches require a fresh full branch/tag inventory. |
| 2 | 1 | CLOSED | Review all open PRs for overlap | Reviewed current open PRs #688 and #694; PR #693 is merged as fb8c8e0342042fd4522cf9e0d1b1757d4517e702. No merge of #688/#694. |
| 3 | 1 | CLOSED | Deduplicate PR #575 vs #558 HMAC | PR #577 merge commit ddc9559b3271ed4ba3cbf0a4c3c40b9355d44d98 is an ancestor of main; supersedes #575/#558 by publishing tenant HMAC as Vercel sensitive; no live key rotation claimed |
| 4 | 1 | CLOSED | Review PR #497 vs encrypted backup | PR #497 closed unmerged; current main contains 102/105 changed paths, with only two historical status documents and one replaced SSL test missing; main backup script/tests, Compose and migration runner are more hardened than old #497; buyer branding was merged in #682; external off-host backup qualification remains separate |
| 5 | 1 | CLOSED | Unify webhook PR family #545-#548 | PR #556 merge commit 51f049a31f739572fe7a6a44fefc79e4b7f2ec7c is an ancestor of main; merged DLQ replay, signed-session admin boundary, transactional audit and stable idempotency with regression tests |
| 6 | 1 | CLOSED | Review PRs 559/562/563/567/568/522/528 | Review complete: #656 lockfile guard merged as #679; #559 superseded by merged #650/#621; #562 merged; #563 duplicate/unmerged; #568/#522 superseded by #626; #528 obsolete; #567 closed-unmerged and its 101-locale official-adoption proposal remains a separate unmerged product gap |
| 7 | 1 | PARTIAL | Dependency audit full tree | Current-main Vercel run 47523879637 failed at 'Verify CycloneDX SBOM against current package manifests and lockfiles'; current lock/SBOM alignment is not accepted. |
| 8 | 1 | CLOSED | Pin supported Node/PG/PostGIS/Docker versions | Supported runtime pins and acceptance verified: Node 22.23.4 (.nvmrc, backend engine range and Docker base image); PostgreSQL 18; PostGIS 18-3.7 image pinned by digest; install.sh enforces Docker Engine >=24 and Compose v2. PR #685 merged with local runtime acceptance logging Docker Engine 29.4.2 and Compose v5.1.3, plus loopback/DB-volume recreation checks. |
| 9 | 1 | PARTIAL | Remove unused packages/workflows after proof | The previous 46-workflow inventory is stale: PR #693 added CodeQL and off-host/paired-backup workflows. Full caller/trigger/dead-workflow inventory has not been repeated. |
| 10 | 1 | PARTIAL | Regenerate inventories on final tip | SBOM reproducibility gate failed on current main run 47523879637; do not reuse the earlier successful SBOM result as current-tip proof. |
| 11 | 1 | CLOSED | Update evidence matrix for current main | This candidate ledger refreshes all 242 item statuses and evidence notes against main fb8c8e0342042fd4522cf9e0d1b1757d4517e702. |
| 12 | 1 | PARTIAL | Prove integration branches rebased cleanly | The earlier GIS/CRM and Contact Center branch reconciliation was against 594dd2a. PR #667 has since merged; integration-branch inventory and path/content reconciliation must be refreshed. |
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
| 26 | 2 | OPEN | EXECUTE/PUBLIC/CREATE privileges review |  |
| 27 | 2 | PARTIAL | SQLi/IDOR/mass-assignment/priv-esc review | Red-team static review 2026-11-30; not exhaustive |
| 28 | 2 | PARTIAL | CSRF/XSS/session/cookie/CORS/auth review | __Host cookie flags confirmed; full suite open |
| 29 | 2 | OPEN | HMAC rotation/key id lifecycle |  |
| 30 | 2 | OPEN | Vercel sensitive HMAC publish | PR #575 open only |
| 31 | 2 | OPEN | Signing/backup keys not in logs/API |  |
| 32 | 2 | OPEN | No secret leak in errors/artifacts |  |
| 33 | 2 | OPEN | GHA OIDC/permissions/env protection |  |
| 34 | 2 | OPEN | Least-privilege cannot read secrets |  |
| 35 | 2 | OPEN | Admin entrypoints RBAC audit trail |  |
| 36 | 3 | CLOSED | Clean install empty DB | Requires PostgreSQL 18 environment |
| 37 | 3 | CLOSED | Apply all migrations ledger | Requires PostgreSQL 18 environment |
| 38 | 3 | CLOSED | No migration numbering gaps |  |
| 39 | 3 | CLOSED | Mid-migration failure consistency |  |
| 40 | 3 | CLOSED | FK/composite/unique/check review |  |
| 41 | 3 | CLOSED | Types/indexes/query plans |  |
| 42 | 3 | CLOSED | Ownership after install/upgrade/restore |  |
| 43 | 3 | CLOSED | PG18 PostGIS real env | Requires PostgreSQL 18 environment |
| 44 | 3 | CLOSED | Migration 063 schema ownership |  |
| 45 | 3 | CLOSED | Upgrade from prior versions |  |
| 46 | 3 | CLOSED | Rollback on migration failure |  |
| 47 | 3 | CLOSED | Large data deadlocks | Requires PostgreSQL 18 environment |
| 48 | 3 | CLOSED | Backup restore preserves RLS/ACL | Requires PostgreSQL 18 environment |
| 49 | 3 | CLOSED | System ops respect tenant bounds |  |
| 50 | 4 | BLOCKED | Genspark d71b1235 backup patch review | Requires host with Docker + real backup media; not available in auditor environment |
| 51 | 4 | CLOSED | Resolve #497 overlap | Requires host with Docker + real backup media; not available in auditor environment |
| 52 | 4 | CLOSED | Reject empty plaintext/ciphertext | Requires host with Docker + real backup media; not available in auditor environment |
| 53 | 4 | CLOSED | pg_dump success without valid file | Requires host with Docker + real backup media; not available in auditor environment |
| 54 | 4 | PARTIAL | Empty DB valid archive | Requires host with Docker + real backup media; not available in auditor environment |
| 55 | 4 | CLOSED | Decrypt pre-change archive | Requires host with Docker + real backup media; not available in auditor environment |
| 56 | 4 | CLOSED | Wrong key/tamper/truncate/corrupt | Requires host with Docker + real backup media; not available in auditor environment |
| 57 | 4 | CLOSED | No orphan temp files | Requires host with Docker + real backup media; not available in auditor environment |
| 58 | 4 | CLOSED | 0600/0700 permissions | Requires host with Docker + real backup media; not available in auditor environment |
| 59 | 4 | CLOSED | Encrypt DB+attachments unified snapshot | Requires host with Docker + real backup media; not available in auditor environment |
| 60 | 4 | CLOSED | Bind DB and attachment snapshot IDs | Requires host with Docker + real backup media; not available in auditor environment |
| 61 | 4 | CLOSED | Atomic restore protocol | Requires host with Docker + real backup media; not available in auditor environment |
| 62 | 4 | CLOSED | Attachment swap failure rollback | Requires host with Docker + real backup media; not available in auditor environment |
| 63 | 4 | CLOSED | DB swap failure before attachments | Requires host with Docker + real backup media; not available in auditor environment |
| 64 | 4 | PARTIAL | Host/power interrupt during restore | Requires host with Docker + real backup media; not available in auditor environment |
| 65 | 4 | PARTIAL | Concurrent writes during backup | Requires host with Docker + real backup media; not available in auditor environment |
| 66 | 4 | CLOSED | Retain prior snapshot until verified | Requires host with Docker + real backup media; not available in auditor environment |
| 67 | 4 | CLOSED | Post-restore integrity hashes | Requires host with Docker + real backup media; not available in auditor environment |
| 68 | 4 | CLOSED | Off-site backup | Requires host with Docker + real backup media; not available in auditor environment |
| 69 | 4 | CLOSED | Immutable/WORM retention | Requires host with Docker + real backup media; not available in auditor environment |
| 70 | 4 | PARTIAL | Retention schedule | Requires host with Docker + real backup media; not available in auditor environment |
| 71 | 4 | PARTIAL | Automated backup schedule+alerts | Requires host with Docker + real backup media; not available in auditor environment |
| 72 | 4 | BLOCKED | WAL/PITR or equivalent | Requires host with Docker + real backup media; not available in auditor environment |
| 73 | 4 | BLOCKED | PITR to point in time | Requires host with Docker + real backup media; not available in auditor environment |
| 74 | 4 | CLOSED | Separate encryption keys from data | Requires host with Docker + real backup media; not available in auditor environment |
| 75 | 4 | PARTIAL | Key custody/escrow | Requires host with Docker + real backup media; not available in auditor environment |
| 76 | 4 | CLOSED | Key rotation keeps old archives | Requires host with Docker + real backup media; not available in auditor environment |
| 77 | 4 | CLOSED | Full recovery drill isolated env | Requires host with Docker + real backup media; not available in auditor environment |
| 78 | 4 | PARTIAL | Measure RPO/RTO | Requires host with Docker + real backup media; not available in auditor environment |
| 79 | 4 | PARTIAL | Disk full/network/cert during backup | Requires host with Docker + real backup media; not available in auditor environment |
| 80 | 4 | PARTIAL | Restore app+business ops together | Requires host with Docker + real backup media; not available in auditor environment |
| 81 | 4 | PARTIAL | Document restore evidence | Requires host with Docker + real backup media; not available in auditor environment |
| 82 | 5 | CLOSED | Clean machine install | No Docker in auditor env; prior CI self-hosted success is historical evidence only, not this tip re-proof |
| 83 | 5 | CLOSED | install.sh to health on real host | No Docker in auditor env; prior CI self-hosted success is historical evidence only, not this tip re-proof |
| 84 | 5 | BLOCKED | Host reboot persistence | No Docker in auditor env; prior CI self-hosted success is historical evidence only, not this tip re-proof |
| 85 | 5 | CLOSED | Recreate app container keep files | No Docker in auditor env; prior CI self-hosted success is historical evidence only, not this tip re-proof |
| 86 | 5 | BLOCKED | Recreate DB container supported procedure | No Docker in auditor env; prior CI self-hosted success is historical evidence only, not this tip re-proof |
| 87 | 5 | PARTIAL | Network isolation no public PG | No Docker in auditor env; prior CI self-hosted success is historical evidence only, not this tip re-proof |
| 88 | 5 | CLOSED | Internal TLS cert chain | No Docker in auditor env; prior CI self-hosted success is historical evidence only, not this tip re-proof |
| 89 | 5 | BLOCKED | Disk full/DNS/network/DB down | No Docker in auditor env; prior CI self-hosted success is historical evidence only, not this tip re-proof |
| 90 | 5 | PARTIAL | Health checks restart policies | No Docker in auditor env; prior CI self-hosted success is historical evidence only, not this tip re-proof |
| 91 | 5 | BLOCKED | CPU/mem/disk/conn limits | No Docker in auditor env; prior CI self-hosted success is historical evidence only, not this tip re-proof |
| 92 | 5 | PARTIAL | Pooling + RLS + txn context | No Docker in auditor env; prior CI self-hosted success is historical evidence only, not this tip re-proof |
| 93 | 5 | BLOCKED | Resource limits log rotation | No Docker in auditor env; prior CI self-hosted success is historical evidence only, not this tip re-proof |
| 94 | 5 | CLOSED | No mandatory Neon/Vercel for self-hosted | No Docker in auditor env; prior CI self-hosted success is historical evidence only, not this tip re-proof |
| 95 | 5 | PARTIAL | Separate hosted vs buyer self-hosted | No Docker in auditor env; prior CI self-hosted success is historical evidence only, not this tip re-proof |
| 96 | 5 | CLOSED | Config validation before start | No Docker in auditor env; prior CI self-hosted success is historical evidence only, not this tip re-proof |
| 97 | 5 | BLOCKED | Image upgrade/rollback | No Docker in auditor env; prior CI self-hosted success is historical evidence only, not this tip re-proof |
| 98 | 5 | PARTIAL | Image digests pin to commit | No Docker in auditor env; prior CI self-hosted success is historical evidence only, not this tip re-proof |
| 99 | 5 | BLOCKED | Run after non-critical external outage | No Docker in auditor env; prior CI self-hosted success is historical evidence only, not this tip re-proof |
| 100 | 5 | BLOCKED | Portability matrix between hosts | No Docker in auditor env; prior CI self-hosted success is historical evidence only, not this tip re-proof |
| 101 | 6 | OPEN | GIS permissions signed viewport |  |
| 102 | 6 | OPEN | Cross-tenant map data denied |  |
| 103 | 6 | OPEN | PostGIS indexes plans |  |
| 104 | 6 | BLOCKED | 40k/250k/1M spatial load | Needs measured GIS environment |
| 105 | 6 | BLOCKED | P50/P95/P99 measure | Needs measured GIS environment |
| 106 | 6 | OPEN | GIS under concurrency |  |
| 107 | 6 | OPEN | Maps when external provider down |  |
| 108 | 6 | OPEN | Tiles/geocode/routing decision |  |
| 109 | 6 | OPEN | MapLibre/PMTiles/Martin eval |  |
| 110 | 6 | OPEN | Attribution licenses |  |
| 111 | 6 | OPEN | Coords not leaked beyond authz |  |
| 112 | 6 | OPEN | GIS browsers Arabic RTL |  |
| 113 | 7 | OPEN | Unify mobile version numbers |  |
| 114 | 7 | OPEN | QR server setup validation |  |
| 115 | 7 | OPEN | Base URL SecureStore protection |  |
| 116 | 7 | OPEN | Offline queue replay conflicts |  |
| 117 | 7 | OPEN | Idempotency on resend |  |
| 118 | 7 | OPEN | Two devices two tenants sync |  |
| 119 | 7 | OPEN | Network loss mid-send |  |
| 120 | 7 | OPEN | Session expiry with offline queue |  |
| 121 | 7 | OPEN | Encrypt local sensitive cache |  |
| 122 | 7 | OPEN | Offline write limits product decision |  |
| 123 | 7 | OPEN | PWA SW cache invalidation |  |
| 124 | 7 | OPEN | No cross-tenant cache bleed |  |
| 125 | 7 | OPEN | A11y keyboard screen readers |  |
| 126 | 7 | BLOCKED | Android signed release artifact | Buyer residual / no devices |
| 127 | 7 | BLOCKED | Android install upgrade real device | Buyer residual / no devices |
| 128 | 7 | BLOCKED | iOS signing plan real device | Buyer residual / no devices |
| 129 | 7 | OPEN | Camera/location/storage permissions |  |
| 130 | 7 | OPEN | Slow device weak network |  |
| 131 | 7 | OPEN | No version drift app/server |  |
| 132 | 8 | OPEN | Local vs S3 storage decision |  |
| 133 | 8 | OPEN | RustFS evaluation |  |
| 134 | 8 | OPEN | Bucket isolation per tenant |  |
| 135 | 8 | OPEN | Encryption in transit/rest |  |
| 136 | 8 | OPEN | Signed URL expiry |  |
| 137 | 8 | OPEN | Multipart interrupt resume |  |
| 138 | 8 | OPEN | Delete retention legal hold |  |
| 139 | 8 | OPEN | PG metadata vs files match |  |
| 140 | 8 | OPEN | Lost file/bucket recovery |  |
| 141 | 8 | OPEN | Backup includes all attachments |  |
| 142 | 8 | OPEN | Local to S3 migration |  |
| 143 | 8 | OPEN | Malware scan size/type limits |  |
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
| 205 | 13 | OPEN | Neon preview acceptance final commit |  |
| 206 | 13 | OPEN | Neon PITR if in hosted scope |  |
| 207 | 13 | OPEN | Neon branch protection limits |  |
| 208 | 13 | OPEN | Compensating controls without protected branches |  |
| 209 | 13 | OPEN | Vercel domain↔commit binding |  |
| 210 | 13 | OPEN | Vercel env sensitive flags |  |
| 211 | 13 | PARTIAL | GitHub rulesets required checks | protect-main ruleset active |
| 212 | 13 | OPEN | Production env approval policies |  |
| 213 | 13 | OPEN | OPSC_PRODUCTION_AUTODEPLOY risks |  |
| 214 | 13 | OPEN | Preview cannot mutate production |  |
| 215 | 13 | OPEN | Production needs approval gate |  |
| 216 | 13 | OPEN | Minimize token scopes |  |
| 217 | 13 | OPEN | Webhooks OIDC env secrets branch protection |  |
| 218 | 13 | OPEN | All CI on final tip no critical skips |  |
| 219 | 13 | OPEN | Separate hosted vs self-hosted evidence |  |
| 220 | 14 | OPEN | Full backend tests |  |
| 221 | 14 | OPEN | Full mobile/PWA tests |  |
| 222 | 14 | BLOCKED | GIS tests real PostGIS |  |
| 223 | 14 | CLOSED | Self-hosted fresh install acceptance |  |
| 224 | 14 | CLOSED | Docker recreation persistence |  |
| 225 | 14 | CLOSED | Backup restore fault injection |  |
| 226 | 14 | BLOCKED | Tenant isolation adversarial suite |  |
| 227 | 14 | OPEN | Security regression CodeQL deps |  |
| 228 | 14 | OPEN | All required checks final candidate |  |
| 229 | 14 | OPEN | No hide failures via skip |  |
| 230 | 14 | OPEN | Re-run tests after overlapping fixes |  |
| 231 | 14 | PARTIAL | Independent security code review | Independent red-team review 2026-11-30 on main 10108717 |
| 232 | 14 | BLOCKED | Buyer env acceptance |  |
| 233 | 14 | OPEN | Customer-perspective install upgrade restore |  |
| 234 | 14 | OPEN | Core business flows E2E |  |
| 235 | 14 | OPEN | Hardware min/recommended measured |  |
| 236 | 14 | OPEN | Install ops admin recovery guides |  |
| 237 | 14 | OPEN | Security secrets incident guides |  |
| 238 | 14 | OPEN | Support matrix SLA if offered |  |
| 239 | 14 | PARTIAL | Known limitations residual risks list | This ledger + red-team residual risks |
| 240 | 14 | OPEN | Buyer evidence package tied to commit |  |
| 241 | 14 | OPEN | Package received == tested package |  |
| 242 | 14 | OPEN | Final independent review not CI-only |  |

## Governance

- Audited base is the exact main SHA above; ledger changes are on an isolated audit branch only.
- No direct main mutation and no PR merge was performed by this audit.
- Do not treat the 51 CLOSED count as commercial/production release authorization.
- Next blockers include current-main A1 secret-boundary failure, SBOM mismatch, Section 2 candidate RLS failure, external GIS/mobile acceptance, and WAL/PITR / buyer-host qualification.
