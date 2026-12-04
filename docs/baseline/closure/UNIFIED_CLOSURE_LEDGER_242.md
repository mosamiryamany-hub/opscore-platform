# OpsCore Unified Closure Ledger (242)

**Generated (UTC):** 2026-12-04T21:42:57.017Z  
**Main tip reviewed:** `9bdaf1e2f95bd9d65cd767372fe5df505d249b9b`  
**Rule:** Zero Illusion — CLOSED only with evidence. CI green ≠ commercial closure.

## Scoreboard

| Status | Count |
|--------|------:|
| CLOSED | 6 |
| PARTIAL | 24 |
| OPEN | 145 |
| BLOCKED | 67 |
| **Total** | **242** |

**Closure progress (CLOSED only):** 6/242

## Why the project is NOT commercially closed

- The license inventory remains `INVENTORY_ONLY_NOT_LEGAL_CLEARANCE` with two unclassified components; the `commercial-licensed` tag label needs legal review.
- Buyer-host qualification, external backup recovery, and production/mobile-device acceptance are not established by the current CI evidence.
- Four unique open PRs remain: #658, #667, #678 and #679. Their open state is not itself a defect; each still needs its own acceptance and merge evidence.
- Integration branches remain divergent from current main.

## CLOSED in this workstream (evidence)

- **#2** Review all open PRs for overlap — all four current open PRs reviewed; stale overlapping PRs #656/#657/#666/#677 closed without merge.
- **#3** Deduplicate PR #575 vs #558 HMAC — #577 merged; exact merge commit is in current main history.
- **#5** Unify webhook PR family #545–#548 — #556 merged with signed-session DLQ replay, transactional audit and stable idempotency.
- **#11** Update evidence matrix for current main — this revalidation refreshes the canonical 242-item JSON and Markdown against `9bdaf1e2f95bd9d65cd767372fe5df505d249b9b`.

## Full register

| ID | Sec | Status | Title | Evidence |
|----|----:|--------|-------|----------|
| 1 | 1 | PARTIAL | Re-match main/commits/tags/branches | main=9bdaf1e2f95bd9d65cd767372fe5df505d249b9b; 192 branches/188 unique heads; 14 historical tags; four duplicate branch-head groups and two duplicate tag-target groups; see SECTION_1_REVALIDATION_2026-12-04.md |
| 2 | 1 | CLOSED | Review all open PRs for overlap | All four current open PRs (#658/#667/#678/#679) reviewed for overlap; superseded drafts #656/#657/#666 and stale audit #677 closed without merge; #666 folded into #667, #656 re-applied as #679, #657 re-applied as #678 |
| 3 | 1 | CLOSED | Deduplicate PR #575 vs #558 HMAC | PR #577 merge commit ddc9559b3271ed4ba3cbf0a4c3c40b9355d44d98 is an ancestor of main; supersedes #575/#558 by publishing tenant HMAC as Vercel sensitive; no live key rotation claimed |
| 4 | 1 | PARTIAL | Review PR #497 vs encrypted backup | PR #497 closed unmerged; PR #657 comparison found buyer branding was the remaining missing requirement at its f924 baseline; current-main implementation is PR #678 and remains unmerged; off-host backup/recovery qualification is tracked separately |
| 5 | 1 | CLOSED | Unify webhook PR family #545-#548 | PR #556 merge commit 51f049a31f739572fe7a6a44fefc79e4b7f2ec7c is an ancestor of main; merged DLQ replay, signed-session admin boundary, transactional audit and stable idempotency with regression tests |
| 6 | 1 | PARTIAL | Review PRs 559/562/563/567/568/522/528 | #559 superseded by merged #650/#621; #562 merged; #563 duplicate/unmerged; #568/#522 re-applied by #626; #528 obsolete; #567 remains closed-unmerged and main locale manifest still marks 105 locales machine_draft/english_fallback with 0/105 production-qualified |
| 7 | 1 | PARTIAL | Dependency audit full tree | root-dependency-audit.json reports 14 root dependencies and zero vulnerabilities; CycloneDX SBOM contains 513 components, 15 license expressions and 2 unclassified; full all-workspace usage/exception audit is not complete |
| 8 | 1 | PARTIAL | Pin supported Node/PG/PostGIS/Docker versions | Node pinned at 22.23.4 (.nvmrc; backend engine >=22.23.4 <23; Docker Node 22.23.4); PostgreSQL 18 and postgis/postgis:18-3.7 digest pinned with pgvector; full buyer OS/host qualification matrix remains incomplete |
| 9 | 1 | OPEN | Remove unused packages/workflows after proof | No package or workflow removals made; no complete reference graph proves any candidate unused |
| 10 | 1 | PARTIAL | Regenerate inventories on final tip | Current main SBOM has 513 components; license inventory binds to SBOM blob e61ceeadcf37502f1dddea2d3604a1bb182ca401 but status remains INVENTORY_ONLY_NOT_LEGAL_CLEARANCE with 2 unclassified; source anchor is 8046588, not the current main head |
| 11 | 1 | CLOSED | Update evidence matrix for current main | This refresh rebinds the 242-item JSON and Markdown ledger to main 9bdaf1e2f95bd9d65cd767372fe5df505d249b9b, updates items 1-12 from item-specific evidence and recomputes all 242 status totals |
| 12 | 1 | OPEN | Prove integration branches rebased cleanly | Both integration branches remain diverged from main: contact-center CRM 73 ahead/108 behind; GIS/CRM sequence 192 ahead/108 behind; no clean rebase or post-rebase acceptance proof |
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
| 24 | 2 | PARTIAL | Pin search_path all DEFINER | Static CREATE defs pinned per audit; dynamic SQL templates in 035 include SET se |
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
| 50 | 4 | BLOCKED | Genspark d71b1235 backup patch review | Requires host with Docker + real backup media; not available in auditor environm |
| 51 | 4 | BLOCKED | Resolve #497 overlap | Requires host with Docker + real backup media; not available in auditor environm |
| 52 | 4 | BLOCKED | Reject empty plaintext/ciphertext | Requires host with Docker + real backup media; not available in auditor environm |
| 53 | 4 | BLOCKED | pg_dump success without valid file | Requires host with Docker + real backup media; not available in auditor environm |
| 54 | 4 | BLOCKED | Empty DB valid archive | Requires host with Docker + real backup media; not available in auditor environm |
| 55 | 4 | BLOCKED | Decrypt pre-change archive | Requires host with Docker + real backup media; not available in auditor environm |
| 56 | 4 | BLOCKED | Wrong key/tamper/truncate/corrupt | Requires host with Docker + real backup media; not available in auditor environm |
| 57 | 4 | BLOCKED | No orphan temp files | Requires host with Docker + real backup media; not available in auditor environm |
| 58 | 4 | BLOCKED | 0600/0700 permissions | Requires host with Docker + real backup media; not available in auditor environm |
| 59 | 4 | BLOCKED | Encrypt DB+attachments unified snapshot | Requires host with Docker + real backup media; not available in auditor environm |
| 60 | 4 | BLOCKED | Bind DB and attachment snapshot IDs | Requires host with Docker + real backup media; not available in auditor environm |
| 61 | 4 | BLOCKED | Atomic restore protocol | Requires host with Docker + real backup media; not available in auditor environm |
| 62 | 4 | BLOCKED | Attachment swap failure rollback | Requires host with Docker + real backup media; not available in auditor environm |
| 63 | 4 | BLOCKED | DB swap failure before attachments | Requires host with Docker + real backup media; not available in auditor environm |
| 64 | 4 | BLOCKED | Host/power interrupt during restore | Requires host with Docker + real backup media; not available in auditor environm |
| 65 | 4 | BLOCKED | Concurrent writes during backup | Requires host with Docker + real backup media; not available in auditor environm |
| 66 | 4 | BLOCKED | Retain prior snapshot until verified | Requires host with Docker + real backup media; not available in auditor environm |
| 67 | 4 | BLOCKED | Post-restore integrity hashes | Requires host with Docker + real backup media; not available in auditor environm |
| 68 | 4 | BLOCKED | Off-site backup | Requires host with Docker + real backup media; not available in auditor environm |
| 69 | 4 | BLOCKED | Immutable/WORM retention | Requires host with Docker + real backup media; not available in auditor environm |
| 70 | 4 | BLOCKED | Retention schedule | Requires host with Docker + real backup media; not available in auditor environm |
| 71 | 4 | BLOCKED | Automated backup schedule+alerts | Requires host with Docker + real backup media; not available in auditor environm |
| 72 | 4 | BLOCKED | WAL/PITR or equivalent | Requires host with Docker + real backup media; not available in auditor environm |
| 73 | 4 | BLOCKED | PITR to point in time | Requires host with Docker + real backup media; not available in auditor environm |
| 74 | 4 | BLOCKED | Separate encryption keys from data | Requires host with Docker + real backup media; not available in auditor environm |
| 75 | 4 | BLOCKED | Key custody/escrow | Requires host with Docker + real backup media; not available in auditor environm |
| 76 | 4 | BLOCKED | Key rotation keeps old archives | Requires host with Docker + real backup media; not available in auditor environm |
| 77 | 4 | BLOCKED | Full recovery drill isolated env | Requires host with Docker + real backup media; not available in auditor environm |
| 78 | 4 | BLOCKED | Measure RPO/RTO | Requires host with Docker + real backup media; not available in auditor environm |
| 79 | 4 | BLOCKED | Disk full/network/cert during backup | Requires host with Docker + real backup media; not available in auditor environm |
| 80 | 4 | BLOCKED | Restore app+business ops together | Requires host with Docker + real backup media; not available in auditor environm |
| 81 | 4 | BLOCKED | Document restore evidence | Requires host with Docker + real backup media; not available in auditor environm |
| 82 | 5 | BLOCKED | Clean machine install | No Docker in auditor env; prior CI self-hosted success is historical evidence on |
| 83 | 5 | BLOCKED | install.sh to health on real host | No Docker in auditor env; prior CI self-hosted success is historical evidence on |
| 84 | 5 | BLOCKED | Host reboot persistence | No Docker in auditor env; prior CI self-hosted success is historical evidence on |
| 85 | 5 | BLOCKED | Recreate app container keep files | No Docker in auditor env; prior CI self-hosted success is historical evidence on |
| 86 | 5 | BLOCKED | Recreate DB container supported procedure | No Docker in auditor env; prior CI self-hosted success is historical evidence on |
| 87 | 5 | BLOCKED | Network isolation no public PG | No Docker in auditor env; prior CI self-hosted success is historical evidence on |
| 88 | 5 | BLOCKED | Internal TLS cert chain | No Docker in auditor env; prior CI self-hosted success is historical evidence on |
| 89 | 5 | BLOCKED | Disk full/DNS/network/DB down | No Docker in auditor env; prior CI self-hosted success is historical evidence on |
| 90 | 5 | BLOCKED | Health checks restart policies | No Docker in auditor env; prior CI self-hosted success is historical evidence on |
| 91 | 5 | BLOCKED | CPU/mem/disk/conn limits | No Docker in auditor env; prior CI self-hosted success is historical evidence on |
| 92 | 5 | BLOCKED | Pooling + RLS + txn context | No Docker in auditor env; prior CI self-hosted success is historical evidence on |
| 93 | 5 | BLOCKED | Resource limits log rotation | No Docker in auditor env; prior CI self-hosted success is historical evidence on |
| 94 | 5 | BLOCKED | No mandatory Neon/Vercel for self-hosted | No Docker in auditor env; prior CI self-hosted success is historical evidence on |
| 95 | 5 | BLOCKED | Separate hosted vs buyer self-hosted | No Docker in auditor env; prior CI self-hosted success is historical evidence on |
| 96 | 5 | BLOCKED | Config validation before start | No Docker in auditor env; prior CI self-hosted success is historical evidence on |
| 97 | 5 | BLOCKED | Image upgrade/rollback | No Docker in auditor env; prior CI self-hosted success is historical evidence on |
| 98 | 5 | BLOCKED | Image digests pin to commit | No Docker in auditor env; prior CI self-hosted success is historical evidence on |
| 99 | 5 | BLOCKED | Run after non-critical external outage | No Docker in auditor env; prior CI self-hosted success is historical evidence on |
| 100 | 5 | BLOCKED | Portability matrix between hosts | No Docker in auditor env; prior CI self-hosted success is historical evidence on |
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


## Next executable batches (order)

1. Land single HMAC sensitive path (#575 or successor) after review.
2. On Docker host: clean migrate 000–077, pool-poison suite, backup/restore fault injection.
3. Rebase webhook family onto tip; admin DLQ RBAC tests.
4. Buyer VPS self-hosted acceptance + off-site backup drill with measured RPO/RTO.
5. Only then discuss AUTHORIZE / commercial attestation.

**Do not announce final closure until CLOSED covers all P0/P1 and buyer acceptance evidence exists.**
