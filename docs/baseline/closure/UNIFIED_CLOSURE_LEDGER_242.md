# OpsCore Unified Closure Ledger (242)

**Generated (UTC):** 2026-12-04T10:21:29.068Z  
**Main tip reviewed:** `f92421820236709e2be9e1701a68fcf9e36fa246`  
**Evidence branch:** `close/s3-s5-postgres-docker-acceptance-20261204` (Draft PR #658; not merged)  
**Rule:** Zero Illusion — CLOSED only with item-level evidence. CI green is not blanket commercial closure.

## Scoreboard

| Status | Count |
|--------|------:|
| CLOSED | 21 |
| PARTIAL | 46 |
| OPEN | 159 |
| BLOCKED | 16 |
| **Total** | **242** |

**Closure progress (CLOSED only):** 21/242

## Current disposition

- Sections s3/s4/s5 were re-executed on ephemeral GitHub-hosted Ubuntu runners: a real disposable PostgreSQL 18 + PostGIS + pgvector service and an isolated Docker Compose project. This is CI-host evidence, not buyer-host qualification. Item statuses are promoted only where the exact acceptance condition was demonstrated.
- The successful evidence is attached to Draft PR #658. Live migration failure injection proves DDL+ledger rollback; Docker acceptance proves PostgreSQL container recreation persistence and loopback-only PostgreSQL host binding. The PR is not merged.
- Production certification remains separate. The logical restore drill deliberately uses `--no-owner --no-acl`; combined encrypted database+attachment off-site snapshot is not yet implemented/proven; RPO/RTO and Neon PITR are not certified.
- External blockers remain: Neon PITR plan/owner access, independent key escrow, buyer-host reboot acceptance, and multi-host portability.
- Vercel deployment and release authorization remain outside this acceptance PR; their checks must be evaluated independently, and this PR does not authorize deployment.

## CLOSED in this workstream

Newly closed from s3/s4/s5: #36, #37, #38, #39, #43, #44, #46, #52, #68, #77, #81, #82, #83, #85, #86, #87, #88, #94, #96.
Previously closed: #18 and #23.

## Full register

| ID | Sec | Status | Title | Evidence |
|---:|---:|---|---|---|
| 1 | 1 | PARTIAL | Re-match main/commits/tags/branches | main=10108717133b verified 2026-11-30 |
| 2 | 1 | PARTIAL | Review all open PRs for overlap | 575/558/545-548/559 open not merged |
| 3 | 1 | OPEN | Deduplicate PR #575 vs #558 HMAC | Neither merged; need single final path |
| 4 | 1 | OPEN | Review PR #497 vs encrypted backup |  |
| 5 | 1 | OPEN | Unify webhook PR family #545-#548 | Not on main |
| 6 | 1 | OPEN | Review PRs 559/562/563/567/568/522/528 |  |
| 7 | 1 | OPEN | Dependency audit full tree |  |
| 8 | 1 | PARTIAL | Pin supported Node/PG/PostGIS/Docker versions | WS-02 decisions on docs branch; not all buyer-tested |
| 9 | 1 | OPEN | Remove unused packages/workflows after proof |  |
| 10 | 1 | PARTIAL | Regenerate inventories on final tip | Phase-0 inventories on tip; need refresh after security PR |
| 11 | 1 | PARTIAL | Update evidence matrix for current main |  |
| 12 | 1 | OPEN | Prove integration branches rebased cleanly |  |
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
| 36 | 3 | CLOSED | Clean install empty DB | Fresh empty PostgreSQL database installed in an isolated disposable Docker Compose project; install.sh HEALTH_GATE_PASS. PR #658 run 47308864779, Docker job 144958751515. |
| 37 | 3 | CLOSED | Apply all migrations ledger | Full migration set applied successfully to two disposable PostgreSQL 18 databases (opscore_http_acceptance, opscore_matrix_test). PR #658 run 47308864779, PG job 144958751364. |
| 38 | 3 | CLOSED | No migration numbering gaps | backend/scripts/migration-preflight.js passed: contiguous migration inventory, no duplicate numbers, no unreserved gaps. Run 47308864779 job 144958750973. |
| 39 | 3 | CLOSED | Mid-migration failure consistency | Live PostgreSQL 18 injected SQLSTATE 22012 after DDL+INSERT; probe table and migration-ledger row both absent after rollback. Run 47313635500, job 144975002296, SHA `4f3f27b347c9bb8cd98d30f4a6213a96ab14234d`. |
| 40 | 3 | PARTIAL | FK/composite/unique/check review | Live tenant composite-FK integrity gate passed on PostgreSQL 18; exhaustive review of every FK/unique/check constraint remains incomplete. Run 47308864779 job 144958751364. |
| 41 | 3 | PARTIAL | Types/indexes/query plans | Live PostGIS scale benchmark verified 40k/250k/1M rows and GiST plan use; this does not qualify every schema type/index/query plan. Artifact 15828462453; run 47308864779. |
| 42 | 3 | PARTIAL | Ownership after install/upgrade/restore | Clean install and database restore succeeded; migration/restore path intentionally does not certify object ownership/GRANT ACL restoration. Run 47308864779; restore evidence explicitly ownershipAndAclRestored=false. |
| 43 | 3 | CLOSED | PG18 PostGIS real env | Real PostgreSQL 18 service with PostGIS 3.7, pgvector and pgcrypto; full live acceptance succeeded. Run 47308864779 job 144958751364. |
| 44 | 3 | CLOSED | Migration 063 schema ownership | Migration 063 was included in successful clean-database migration application; its SQL contains explicit opscore_auth_definer schema/table/function ownership postconditions. Run 47308864779 job 144958751364. |
| 45 | 3 | OPEN | Upgrade from prior versions | Fresh-database migration path proven; upgrade from previous released schema/version remains untested. |
| 46 | 3 | CLOSED | Rollback on migration failure | Live PostgreSQL 18 failure injection proved transaction rollback for DDL and ledger write. Run 47313635500, job 144975002296, SHA `4f3f27b347c9bb8cd98d30f4a6213a96ab14234d`. |
| 47 | 3 | OPEN | Large data deadlocks | PostgreSQL 18 and 1M-row PostGIS scale execution proven; deadlock-specific concurrent migration/data stress and retry evidence not executed. |
| 48 | 3 | PARTIAL | Backup restore preserves RLS/ACL | Logical restore drill matched RLS policies/catalog and row-content fingerprints; main restore path uses --no-owner/--no-acl and explicitly does not certify restored ownership/GRANT ACLs. Run 47308864779. |
| 49 | 3 | PARTIAL | System ops respect tenant bounds | 67 source-derived API routes passed tenant A/B read/write and cross-tenant denial; complete inventory of all system/maintenance operations remains open. Artifact 15826918843. |
| 50 | 4 | OPEN | Genspark d71b1235 backup patch review | Historical backup patch review is not resolved by this run; current PostgreSQL/Docker acceptance validates main-line behavior only. |
| 51 | 4 | OPEN | Resolve #497 overlap | PR #497 remains closed without merge; overlap and missing capability reconciliation still required. |
| 52 | 4 | CLOSED | Reject empty plaintext/ciphertext | CI encrypted-backup safety tests passed: empty/unreadable plaintext and zero-payload ciphertext are rejected; no ciphertext/plaintext residue is left. OpsCore CI run 47308864743, verify job 144958750779. |
| 53 | 4 | PARTIAL | pg_dump success without valid file | Backup code rejects empty/non-regular dump and runs pg_restore --list; B2 restore succeeded, but no fault-injected pg_dump-success/invalid-file regression run was recorded. |
| 54 | 4 | OPEN | Empty DB valid archive | Restore target emptiness is tested; an empty source database producing a valid archive has not been qualified. |
| 55 | 4 | OPEN | Decrypt pre-change archive | No backward-compatibility restore test for a pre-change encrypted archive was run. |
| 56 | 4 | PARTIAL | Wrong key/tamper/truncate/corrupt | CI AES-256-GCM tests cover wrong key, tampering, zero ciphertext and truncation; independent malformed-header/corrupt-format matrix is not exhaustive. Run 47308864743 verify job 144958750779. |
| 57 | 4 | PARTIAL | No orphan temp files | Backup implementation removes work/temp files in finally and successful run completed; crash/kill fault-injection proving no orphan files is not tested. |
| 58 | 4 | PARTIAL | 0600/0700 permissions | Implementation sets 0700 work/output directories and 0600 key/backup files; no full filesystem permission audit artifact was produced. |
| 59 | 4 | OPEN | Encrypt DB+attachments unified snapshot | B2 object contains encrypted PostgreSQL dump only; attachment archive remains a separate local tar.gz and is not included in the same encrypted off-site snapshot. |
| 60 | 4 | OPEN | Bind DB and attachment snapshot IDs | No single snapshot manifest/ID cryptographically binds the PostgreSQL dump and attachment archive. |
| 61 | 4 | PARTIAL | Atomic restore protocol | Database restore stages into a separate database and retains prior database; the combined DB+attachment restore is not yet one atomic transaction. |
| 62 | 4 | PARTIAL | Attachment swap failure rollback | Corrupt paired tar.gz is rejected before backup/DB swap; Docker acceptance confirms live DB rows unchanged (run 47311960857/job 144969280280). Mid-extraction rollback remains unproven. |
| 63 | 4 | PARTIAL | DB swap failure before attachments | Database staging and retained prior database are proven; explicit fault injection at DB swap boundary before attachment swap is not proven. |
| 64 | 4 | OPEN | Host/power interrupt during restore | No host/power interruption recovery test. |
| 65 | 4 | OPEN | Concurrent writes during backup | No concurrent-writer consistency test across database and attachment snapshot capture. |
| 66 | 4 | PARTIAL | Retain prior snapshot until verified | Docker acceptance proves previous database retained until restored database passed health/data checks; equivalent retention/rollback guarantee for paired attachment snapshot is not fully proven. Run 47308864779. |
| 67 | 4 | PARTIAL | Post-restore integrity hashes | B2 remote object readback SHA-256 matched encrypted local file; PostgreSQL restore content totals and logical-drill row fingerprints passed, but per-object attachment/post-restore integrity hashes for the combined snapshot are absent. |
| 68 | 4 | CLOSED | Off-site backup | Current-main backup run 47300439314 uploaded AES-256-GCM PostgreSQL archive to Backblaze B2; remote readback/decrypt and isolated PG18 restore passed (139 tables, 9,750 rows, 79 migration records). Artifact 15824063936; source f924218. |
| 69 | 4 | PARTIAL | Immutable/WORM retention | B2 Object Lock Governance retention verified for 35 days (until 2027-01-08); Governance mode can be bypassed by appropriately privileged credentials and is not Compliance mode. Run 47300439314. |
| 70 | 4 | PARTIAL | Retention schedule | Workflow config applies 35-day object retention and daily 02:40 UTC schedule; this evidence run was manual dispatch, not a scheduled-cycle observation. |
| 71 | 4 | PARTIAL | Automated backup schedule+alerts | Daily cron and autorun flag plus fail-fast jobs exist; this evidence is a manually authorized run and does not prove alert delivery or a completed scheduled-cycle notification. |
| 72 | 4 | BLOCKED | WAL/PITR or equivalent | Production Neon PITR/continuous recovery remains constrained by current Neon plan and protected-branch capability; disposable logical restore is not PITR. |
| 73 | 4 | BLOCKED | PITR to point in time | Production point-in-time restore was not run; the PITR job was skipped on PR #658 and remains dependent on Neon plan/owner authorization. |
| 74 | 4 | PARTIAL | Separate encryption keys from data | AES-256-GCM key is injected as a protected production-backup environment secret, separate from B2 objects; key lifecycle/rotation/escrow custody is not proven. |
| 75 | 4 | BLOCKED | Key custody/escrow | Independent key escrow/custodian process requires an owner-controlled external destination and access policy not present in this run. |
| 76 | 4 | OPEN | Key rotation keeps old archives | Key rotation with continued decryptability of old archives has not been executed. |
| 77 | 4 | CLOSED | Full recovery drill isolated env | Real full PostgreSQL custom-format backup was encrypted, read back from B2, decrypted, and restored into disposable PostgreSQL 18; 139 tables/9,750 rows/79 migration records and required extensions verified. Run 47300439314; artifact 15824063936. Scope excludes ACL/owner and attachments. |
| 78 | 4 | OPEN | Measure RPO/RTO | RPO and RTO were explicitly NOT_CERTIFIED; no timed recovery objective measurement was produced. |
| 79 | 4 | OPEN | Disk full/network/cert during backup | Disk-full, network interruption, certificate expiry, and backup-tool failure injection matrix not executed. |
| 80 | 4 | PARTIAL | Restore app+business ops together | Self-hosted Docker restore brought application health back and restored file-volume sentinel; post-restore business transaction/closeout workflow was not replayed. |
| 81 | 4 | CLOSED | Document restore evidence | Item-level evidence is recorded in docs/baseline/closure/evidence/S3_S4_S5_ACCEPTANCE_20261204.json and linked GitHub Actions artifacts/runs 47308864779 and 47300439314. |
| 82 | 5 | CLOSED | Clean machine install | Clean Ubuntu GitHub-hosted runner built a unique Docker Compose project and completed clean install. Run 47308864779 job 144958751515; separate run 47308864548 also passed. |
| 83 | 5 | CLOSED | install.sh to health on real host | install.sh executed against real PostgreSQL 18 Docker containers on a clean ephemeral GitHub-hosted Ubuntu runner and passed health gate; restore/backup checks completed. Run 47308864779 job 144958751515. |
| 84 | 5 | BLOCKED | Host reboot persistence | Host reboot persistence requires a buyer-controlled VM/physical host lifecycle test; ephemeral GitHub runner cannot reboot the host and then continue the same acceptance session. |
| 85 | 5 | CLOSED | Recreate app container keep files | Named attachment volume sentinel survived docker compose up --force-recreate --no-deps app; subsequent attachment archive/restore recovered it. Run 47308864779 job 144958751515. |
| 86 | 5 | CLOSED | Recreate DB container supported procedure | Forced PostgreSQL container recreation, `pg_isready`, app restart/health, database sentinel and attachment sentinel all passed. Run 47314457733, job 144977795471, SHA `8c6cc25db2c61604847318b4c4f9cec1beeb3f96`. |
| 87 | 5 | CLOSED | Network isolation no public PG | `docker compose port db 5432` asserted `127.0.0.1:5432`; any non-loopback binding fails acceptance. Run 47314457733, job 144977795471, SHA `8c6cc25db2c61604847318b4c4f9cec1beeb3f96`. |
| 88 | 5 | CLOSED | Internal TLS cert chain | Self-hosted migration and app DB connections ran with sslmode=verify-full and CA verification in an isolated ephemeral Docker Compose runner; clean install/migrations/health passed. Compose binds PostgreSQL server cert/key and mounts CA to migrate/app. Run 47308864779 job 144958751515. |
| 89 | 5 | OPEN | Disk full/DNS/network/DB down | Disk-full, DNS loss, network partition and database outage fault-injection not executed. |
| 90 | 5 | PARTIAL | Health checks restart policies | DB/app healthchecks and restart policies are configured and health gate passed; restart-after-crash policy behavior was not fault-injected. |
| 91 | 5 | OPEN | CPU/mem/disk/conn limits | CPU/memory/PID/connection cap enforcement and exhaustion measurements not evidenced. |
| 92 | 5 | PARTIAL | Pooling + RLS + txn context | Live PostgreSQL 18 runtime role tests passed pool reuse, signed transaction context, RLS and cross-tenant rejection over 67 routes; no same test was executed inside buyer self-hosted Compose. Runs 47308864779. |
| 93 | 5 | OPEN | Resource limits log rotation | Container log rotation/resource-limit behavior has not been exercised or recorded. |
| 94 | 5 | CLOSED | No mandatory Neon/Vercel for self-hosted | Self-hosted Docker workflow has contents:read only, no Neon/Vercel secrets or service dependencies; clean install/health/backup/restore passed without those services. Workflow .github/workflows/self-hosted-local-acceptance.yml. |
| 95 | 5 | PARTIAL | Separate hosted vs buyer self-hosted | Hosted and buyer self-hosted paths are separate (Neon/Vercel workflow vs Docker Compose); complete side-by-side buyer acceptance matrix is not yet evidenced. |
| 96 | 5 | CLOSED | Config validation before start | install.sh validates required secrets, rejects placeholders/weak defaults, validates migration target/host/database confirmation and compose secret boundary before startup; clean install passed. Run 47308864779 job 144958751515. |
| 97 | 5 | OPEN | Image upgrade/rollback | Image upgrade/rollback across two released image versions has not been executed. |
| 98 | 5 | PARTIAL | Image digests pin to commit | Caddy image digest is pinned and application/database images are built from the tested checkout; complete immutable digest pinning and upgrade provenance for every service is not proven. |
| 99 | 5 | OPEN | Run after non-critical external outage | No controlled run while a non-critical external provider was unavailable. |
| 100 | 5 | BLOCKED | Portability matrix between hosts | Cross-host portability needs more than the single Ubuntu Docker host available in CI (e.g. buyer-supported OS/architecture/host matrix). |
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

## Evidence sources

- Draft PR #658: https://github.com/mosamiryamany-hub/opscore-platform/pull/658
- PostgreSQL 18 / live migration rollback / item-level acceptance: https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/47313635500
- Docker DB recreation and loopback-only binding acceptance: https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/47314457733
- Earlier independent self-hosted Docker acceptance: https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/47308864548
- OpsCore CI on the PR: https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/47308864743
- Main encrypted B2 backup and isolated full PostgreSQL 18 restore: https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/47300439314
- Detailed proof record: `docs/baseline/closure/evidence/S3_S4_S5_ACCEPTANCE_20261204.json`
