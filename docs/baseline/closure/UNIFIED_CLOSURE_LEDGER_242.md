# OpsCore Unified Closure Ledger (242)

**Generated (UTC):** 2026-12-05T10:55:00Z  
**Main tip reviewed:** `4fa436f89406c04816bd1d615b4a73262f057e25`  
**Rule:** Zero Illusion — CLOSED only with evidence. CI green ≠ commercial closure.

## Scoreboard

| Status | Count |
|--------|------:|
| CLOSED | 28 |
| PARTIAL | 14 |
| OPEN | 133 |
| BLOCKED | 67 |
| **Total** | **242** |

**Closure progress (CLOSED only):** 28/242

## Why the project is NOT commercially closed

- The license inventory remains `INVENTORY_ONLY_NOT_LEGAL_CLEARANCE` with two unclassified components; the `commercial-licensed` tag label needs legal review.
- Buyer-host qualification, external backup recovery, and production/mobile-device acceptance are not established by the current CI evidence.
- One unique open PR remains: #667 (separate mobile experience/invitation signup Draft); it is outside Section 2. PR #686/#687 ledger reconciliation changes are merged.
- Integration branches remain divergent from current main.

## CLOSED in this workstream (evidence)

- **#1** Re-match main/commits/tags/branches — exact refs inventory: 199 branches, 195 unique heads, four duplicate-head groups; 14 tags and 11 unique resolved targets, all ancestors of main.
- **#2** Review all open PRs for overlap — current open PRs #667/#686 reviewed; #679/#682/#685 merged; superseded/stale PR dispositions recorded.
- **#7** Dependency audit full tree — root/backend lock graphs and 519-package mobile full-tree/production audit gates reviewed; no unaccepted findings in the cited main Vercel gate.
- **#8** Pin supported Node/PG/PostGIS/Docker versions — Node 22.23.4, PostgreSQL 18, PostGIS digest, Docker/Compose minimums and #685 runtime acceptance evidence recorded.
- **#9** Remove unused packages/workflows after proof — all 46 workflows and 10 mobile direct dependencies reviewed; no proven-unused item, so no deletion justified.
- **#3** Deduplicate PR #575 vs #558 HMAC — #577 merged; exact merge commit is in current main history.
- **#4** Review PR #497 vs encrypted backup — current main contains the functional files; buyer branding merged as #682; older backup code is superseded by more hardened main implementations.
- **#5** Unify webhook PR family #545–#548 — #556 merged with signed-session DLQ replay, transactional audit and stable idempotency.
- **#6** Review PRs #559/#562/#563/#567/#568/#522/#528 — all reviewed; merged replacements, duplicates, obsolete work and the unmerged locale-adoption gap are recorded.
- **#10** Regenerate inventories on final tip — the main Vercel run reproduced and byte-compared the SBOM and third-party inventory; exact blob binding and pre/post verification passed.
- **#11** Update evidence matrix for current main — the Section 1 revalidation was completed earlier; this Section 2 revalidation is recorded separately against the exact current main tip.
- **#12** Reconcile integration branches — all 70 unique changed paths exist on main; both divergent branches are retained unchanged with explicit no-rebase/no-merge disposition.
- **#21** Tenant-table policy inventory — PostgreSQL 18.7: 127/127 tenant-key tables ENABLE+FORCE RLS; 263 policies, 130 restrictive signed boundaries, zero missing policies/boundaries or raw-GUC policies.
- **#22** Effective runtime/worker/migrator privileges — 414 table-role entries across 138 app tables; zero elevated entries; database/schema CREATE denied; migrator NOLOGIN / INHERIT FALSE / SET TRUE.
- **#26** Function ACL closure — 24 app functions across both owners, zero PUBLIC EXECUTE, full effective ACLs and default function ACLs for both owners, no missing owners.
- **#31/#32** Synthetic signing/backup secret canary — 8/8 surfaces PASS; 212 artifacts/files scanned, zero scan errors, negative control detected; synthetic keys only.
- **#35** Admin route RBAC/audit — 43/43 inventoried admin routes deny member sessions with chained decisions; audit tamper detection 4/4 and owner-positive control pass on current-head CI run 47511751525.
- **#20** Signed RLS negative matrix — live PostgreSQL 18.7 acceptance proves missing/raw-GUC identity rejection, expired and forged signatures, altered tenant/purpose, wrong backend PID/transaction/request IDs, and transaction replay denial; artifact 15925748355 records eight negative probes PASS and cleanup PASS.
- **#33** OIDC scope and environment protection — allowlisted `id-token: write` jobs, 5/5 negative-control gate, and active `protect-main` ruleset with mandatory `verify`, `vercel-contract-verify`, and `isolated-postgres-rls-and-http-acceptance` checks. Single-human limitation is disclosed; technical compensating controls are tracked under #34.

## Full register

| ID | Sec | Status | Title | Evidence |
|----|----:|--------|-------|----------|
| 1 | 1 | CLOSED | Re-match main/commits/tags/branches | 199 branches/195 unique heads; 14 tags/11 unique targets; duplicate groups and dispositions documented |
| 2 | 1 | CLOSED | Review all open PRs for overlap | Current open PRs #667/#686 reviewed; #679/#682/#685 merged; superseded drafts closed |
| 3 | 1 | CLOSED | Deduplicate PR #575 vs #558 HMAC | PR #577 merge commit ddc9559b3271ed4ba3cbf0a4c3c40b9355d44d98 is an ancestor of main; supersedes #575/#558 by publishing tenant HMAC as Vercel sensitive; no live key rotation claimed |
| 4 | 1 | CLOSED | Review PR #497 vs encrypted backup | 102/105 paths present; missing items are historical docs/test replaced by equivalent; branding merged as #682; main backup path is more hardened |
| 5 | 1 | CLOSED | Unify webhook PR family #545-#548 | PR #556 merge commit 51f049a31f739572fe7a6a44fefc79e4b7f2ec7c is an ancestor of main; merged DLQ replay, signed-session admin boundary, transactional audit and stable idempotency with regression tests |
| 6 | 1 | CLOSED | Review PRs 559/562/563/567/568/522/528 | All named PRs reviewed; alternatives and remaining #567 product gap documented |
| 7 | 1 | CLOSED | Dependency audit full tree | Root/backend lock graphs fully covered; 519-package mobile full-tree and production audit gates passed; root npm audit 0 vulnerabilities |
| 8 | 1 | CLOSED | Pin supported Node/PG/PostGIS/Docker versions | Node 22.23.4; PostgreSQL 18; PostGIS 18-3.7 digest; Docker Engine 24+ and Compose v2 gate; runtime accepted on Engine 29.4.2/Compose 5.1.3 |
| 9 | 1 | CLOSED | Remove unused packages/workflows after proof | 46 workflows and 10 mobile direct dependencies reviewed; none proven unused; no deletion justified |
| 10 | 1 | CLOSED | Regenerate inventories on final tip | Main Vercel gate regenerated SBOM/license inventory and byte-compared exact committed artifacts; PASS logged |
| 11 | 1 | CLOSED | Update evidence matrix for current main | Rebound JSON/Markdown to current main and recalculated 242 totals |
| 12 | 1 | CLOSED | Reconcile integration branches | 70 unique changed paths all exist on main; divergent branches retained unchanged; no rebase/merge/deletion |
| 13 | 2 | PARTIAL | Tenant A/B isolation all paths | 346-route live matrix + PostgreSQL 18 RLS/worker evidence; all-path and production certification limits remain. |
| 14 | 2 | CLOSED | Pool poisoning test | PostgreSQL 18 live pool reuse/exception/rollback suite, including process-crash and unrelated-setting reset tests: 7/7 passed, 0 skipped. |
| 15 | 2 | CLOSED | Crash mid bind test | PostgreSQL 18 child-process SIGKILL after signed bind; backend PID termination and fresh-backend clean GUC state verified. |
| 16 | 2 | CLOSED | releaseTenantClient RESET ALL proven | PostgreSQL 18 same-backend reuse test proves poisoned application_name returns to baseline after RESET ALL. |
| 17 | 2 | PARTIAL | Remove dangerous set_config session paths | Adapter and compatibility helpers still bind backend-session context; verified-principal path is transaction-local, but store/server identity and legacy consumers depend on request-owned session continuity. Migrate callsites and transaction boundaries before removing session scope. |
| 18 | 2 | CLOSED | Block withTransaction without signed context | Naked withTransaction rejected with TENANT_SIGNED_CONTEXT_REQUIRED; regression retained. |
| 19 | 2 | PARTIAL | Audit pool.query/connect bypass ALS | Fail-closed source inventory gate passed on current head after removing a tautological assertion; PgDatabase direct pool.query fallbacks outside ALS remain. |
| 20 | 2 | CLOSED | Invalid/expired/forged context tests | Live PostgreSQL 18.7 artifact 15925748355: raw-GUC/missing assertion, expired, forged signature, altered tenant/purpose, wrong backend PID/transaction/request ID and transaction replay all rejected; cleanup PASS. |
| 21 | 2 | CLOSED | FORCE RLS all sensitive tables | Run 47512013063 artifact 15929263601: 127/127 tenant-key tables ENABLE+FORCE RLS; 263 policies, 130 restrictive signed boundaries, no missing policies/boundaries, no raw GUC or unexpected owners. |
| 22 | 2 | CLOSED | Role privilege review runtime/worker/migrator | Run 47512013063 artifact 15929263601: 414 effective table-role entries / 138 tables, zero elevated entries or restricted-role owners; DB/schema CREATE denied; migrator NOLOGIN, INHERIT FALSE / SET TRUE. |
| 23 | 2 | CLOSED | SECURITY DEFINER unpinned audit | Exact-main strict A7 audit and live PostgreSQL SECURITY DEFINER catalog test passed. |
| 24 | 2 | CLOSED | Pin search_path all DEFINER | Migrations 078/079 + live exact ordered pg_proc.proconfig check passed. |
| 25 | 2 | CLOSED | A7 fail CI if unpinned | Strict A7 audit is an actual CI step; strict failure regression tests present. |
| 26 | 2 | CLOSED | EXECUTE/PUBLIC/CREATE privileges review | Run 47512013063 artifact 15929263601: 24 functions across both app owners, zero PUBLIC EXECUTE, effective runtime/worker/migrator ACLs, default ACLs for both owners and no missing owners. |
| 27 | 2 | PARTIAL | SQLi/IDOR/mass-assignment/priv-esc review | Live HTTP probes pass for cross-tenant session revocation IDOR, membership BOLA/role mass-assignment, and work-order tenant/creator/admin-field mass-assignment; SQLi and privilege-escalation review remain. |
| 28 | 2 | PARTIAL | CSRF/XSS/session/cookie/CORS/auth review | HTTP probes pass for Secure/HttpOnly/SameSite=Strict cookie, CSP/security headers, hostile CORS rejection and cross-site logout without cookie; browser-executed XSS/CSRF and full expiry/revocation coverage remain. |
| 29 | 2 | PARTIAL | HMAC rotation/key id lifecycle | Disposable PG18.7 drill passes dual-key overlap, old-key expiry/revocation and future not_before enforcement with synthetic keys; production rotation and cross-deployment rollout/rollback remain unproven. |
| 30 | 2 | CLOSED | Vercel sensitive HMAC publish | Vercel production HMAC variables verified as sensitive/secret with decrypt=false; key ID encrypted metadata. |
| 31 | 2 | CLOSED | Signing/backup keys not in logs/API | Synthetic canary artifact 15929114208: source, observability, structured log, backup CLI, API error and server log redaction all PASS; no production keys read/changed. |
| 32 | 2 | CLOSED | No secret leak in errors/artifacts | Synthetic canary artifact 15929114208: 212 files scanned, zero scan errors, negative control detected; scanner fail-closed on incomplete ZIP/file scans. |
| 33 | 2 | CLOSED | GHA OIDC/permissions/env protection | Exact-head allowlist policy + 5/5 scope gate; active protect-main ruleset requires three mandatory status checks and has no bypass actors. Single-human limitation disclosed; technical substitutes tracked under #34. |
| 34 | 2 | PARTIAL | Least-privilege cannot read secrets | No second human will be added by user decision. Active protect-main ruleset has no bypass actors and requires verify/vercel-contract-verify/isolated-postgres acceptance; OIDC scope is allowlisted. Fail-closed production secret/deployment denial and audit proof remain. |
| 35 | 2 | OPEN | Admin entrypoints RBAC audit trail | Complete admin entrypoint RBAC and tamper-resistant audit review incomplete. |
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

1. Continue tenant isolation and PostgreSQL adversarial coverage (Section 2).
2. Complete buyer-host backup/restore and off-site recovery qualification (Sections 4–5).
3. Complete GIS, mobile and storage product acceptance (Sections 6–8).
4. Complete webhook hardening and tenant-scoped replay verification (Section 9).
5. Complete white-label/demo isolation, observability, legal/SBOM review, deployment governance and buyer acceptance (Sections 10–14).

**Do not announce final closure until CLOSED covers all P0/P1 and buyer acceptance evidence exists.**


## Section 2 current-head supplemental evidence (2026-12-05)

- Exact audit branch HEAD: `87fa2453f8695a0a294b9a91288f3d0830e5b559`.
- PostgreSQL/Self-hosted run [47499104010](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/47499104010) completed **success** on that exact HEAD. Its jobs passed migration inventory/local regression, clean Docker install + backup/restore + attachment persistence, and real PostgreSQL 18 + PostGIS + pgvector migration/RLS/restore acceptance. Historical Neon PITR and Preview subjobs were skipped and are not claimed as passes.
- Artifact `15923558343` (`signed-tenant-postgres-18-ci-coverage-47499104010`) reports 67/67 HTTP routes PASS with signed tenant context, session and transaction binding, raw-GUC tamper denial, and cross-tenant denial. Its source commit hint is the PR merge candidate; pipeline ID is 47499104010 and artifact was attached to the run on the exact branch HEAD.
- Artifact `15923558775` (`opscore-dispatcher-map-authenticated-postgis-e2e`) reports authenticated Tenant A/B spatial/browser isolation PASS, forged organization ID rejected with HTTP 403, viewport debounce/out-of-order handling PASS, no browser page errors, and responsive/RTL checks PASS.
- These are disposable CI / browser acceptance proofs, not production certification. They improve items 13 and 27/28 evidence only in the API/GIS/browser scope; they do not prove notification fanout, all background/file/DLQ paths, general adversarial SQLi/IDOR/mass-assignment, or complete session/CSRF/XSS/CORS review. No item status is upgraded solely by this supplement.
- At the time of this update, OpsCore CI run `47499104048` and Vercel run `47499103998` remained in progress; therefore full CI on this HEAD was not yet green.
