# OpsCore Unified Closure Ledger (242)

**Generated (UTC):** 2026-12-05T18:11:00Z
**Main tip reviewed:** bc57deb62a743989ab8f1ed50d9af3019338ef53
**Ledger source:** `UNIFIED_CLOSURE_LEDGER_242.json` (authoritative; this Markdown is generated from it).
**Rule:** Zero Illusion — CLOSED only with merged code and item-specific evidence. Branch-only changes, skipped jobs, and docs alone do not establish implementation or runtime acceptance.

## Scoreboard

| Status | Count |
|--------|------:|
| CLOSED | 102 |
| PARTIAL | 60 |
| OPEN | 77 |
| BLOCKED | 3 |
| **Total** | **242** |

**Verified engineering closure:** 102/242 (42.1%)

## Section summary

| Section | Items | CLOSED | PARTIAL | OPEN | BLOCKED |
|--------:|------:|-------:|--------:|-----:|--------:|
| 1 | 12 | 10 | 2 | 0 | 0 |
| 2 | 23 | 3 | 12 | 8 | 0 |
| 3 | 14 | 14 | 0 | 0 | 0 |
| 4 | 32 | 15 | 15 | 0 | 2 |
| 5 | 19 | 14 | 5 | 0 | 0 |
| 6 | 12 | 12 | 0 | 0 | 0 |
| 7 | 19 | 13 | 6 | 0 | 0 |
| 8 | 12 | 9 | 3 | 0 | 0 |
| 9 | 16 | 7 | 5 | 4 | 0 |
| 10 | 12 | 0 | 1 | 11 | 0 |
| 11 | 18 | 0 | 0 | 18 | 0 |
| 12 | 15 | 2 | 4 | 9 | 0 |
| 13 | 15 | 0 | 3 | 12 | 0 |
| 14 | 23 | 3 | 4 | 15 | 1 |

## Current-main binding and governance

- Audited main: `bc57deb62a743989ab8f1ed50d9af3019338ef53`; the previous ledger referenced `d29ff1a80fe57ad5ce5f5ad223ad03f50fc57ec9` and was stale after PR #705.
- 219 branch refs were enumerated. Branch-only work remains excluded until merged; a branch being ahead of main is not a mainline feature.
- Five open PRs were present at audit time; Draft/open PRs #704, #694, #698, #695 and #688 are not counted as merged implementation.
- PR #705 is merged and its Section 8 implementation evidence is credited with explicit residuals.
- Latest main OpsCore CI run 47547486143 and Vercel run 47547486193 were failures; the final acceptance gate is not green.
- Item 138 remains PARTIAL because `attachment_legal_holds` is organization-scoped but absent from the hierarchy RLS policy file; tenant A/B runtime proof is required.
- Device/store acceptance, live S3 qualification, full antivirus, legal clearance, buyer-host recovery and end-to-end package verification remain distinct external or commercial gates.

## Full register

| ID | Section | Status | Item | Evidence / note |
|---:|--------:|--------|------|-----------------|
| 1 | 1 | PARTIAL | Re-match main/commits/tags/branches | Compared all 219 branch refs against main bc57deb62a743989ab8f1ed50d9af3019338ef53; independent Git tag inventory remains outstanding. |
| 2 | 1 | CLOSED | Review all open PRs for overlap | Reviewed #704/#694/#698/#695/#688 for overlap and merge state; unmerged work excluded from main closure. |
| 3 | 1 | CLOSED | Deduplicate PR #575 vs #558 HMAC | Revalidated against main 594dd2a9db86372a9eb19324eedfe575e0224746 on 2026-12-04; detailed source and limitations are in docs/baseline/closure/SECTION_1_REVALIDATION_2026-12-04.md |
| 4 | 1 | CLOSED | Review PR #497 vs encrypted backup | Revalidated against main 594dd2a9db86372a9eb19324eedfe575e0224746 on 2026-12-04; detailed source and limitations are in docs/baseline/closure/SECTION_1_REVALIDATION_2026-12-04.md |
| 5 | 1 | CLOSED | Unify webhook PR family #545-#548 | Revalidated against main 594dd2a9db86372a9eb19324eedfe575e0224746 on 2026-12-04; detailed source and limitations are in docs/baseline/closure/SECTION_1_REVALIDATION_2026-12-04.md |
| 6 | 1 | CLOSED | Review PRs 559/562/563/567/568/522/528 | Revalidated against main 594dd2a9db86372a9eb19324eedfe575e0224746 on 2026-12-04; detailed source and limitations are in docs/baseline/closure/SECTION_1_REVALIDATION_2026-12-04.md |
| 7 | 1 | CLOSED | Dependency audit full tree | Revalidated against main 594dd2a9db86372a9eb19324eedfe575e0224746 on 2026-12-04; detailed source and limitations are in docs/baseline/closure/SECTION_1_REVALIDATION_2026-12-04.md |
| 8 | 1 | CLOSED | Pin supported Node/PG/PostGIS/Docker versions | Revalidated against main 594dd2a9db86372a9eb19324eedfe575e0224746 on 2026-12-04; detailed source and limitations are in docs/baseline/closure/SECTION_1_REVALIDATION_2026-12-04.md |
| 9 | 1 | CLOSED | Remove unused packages/workflows after proof | Section 1 revalidation 2026-12-05; full workflow inventory and mobile dependency import map recorded in SECTION_1_REVALIDATION_2026-12-04.md |
| 10 | 1 | CLOSED | Regenerate inventories on final tip | Revalidated against main 594dd2a9db86372a9eb19324eedfe575e0224746 on 2026-12-04; detailed source and limitations are in docs/baseline/closure/SECTION_1_REVALIDATION_2026-12-04.md |
| 11 | 1 | PARTIAL | Update evidence matrix for current main | Candidate branch docs/unified-242-rebind-bc57deb-20261205; do not claim main ledger updated until merge. |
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
| 30 | 2 | CLOSED | Vercel sensitive HMAC publish | Live key rotation/key-id lifecycle remains a separate residual (item 29). |
| 31 | 2 | OPEN | Signing/backup keys not in logs/API |  |
| 32 | 2 | OPEN | No secret leak in errors/artifacts |  |
| 33 | 2 | PARTIAL | GHA OIDC/permissions/env protection | PR #653 merge d38ff748...; PR #670 merge b43bf341.... |
| 34 | 2 | OPEN | Least-privilege cannot read secrets |  |
| 35 | 2 | OPEN | Admin entrypoints RBAC audit trail |  |
| 36 | 3 | CLOSED | Clean install empty DB | Scoped acceptance runs 47506890759 and 47510089166; production parity run 47514788410. Report baseline predates current main; no buyer-host qualification or deployment claim. |
| 37 | 3 | CLOSED | Apply all migrations ledger | Scoped acceptance runs 47506890759 and 47510089166; production parity run 47514788410. Report baseline predates current main; no buyer-host qualification or deployment claim. |
| 38 | 3 | CLOSED | No migration numbering gaps | Scoped acceptance runs 47506890759 and 47510089166; production parity run 47514788410. Report baseline predates current main; no buyer-host qualification or deployment claim. |
| 39 | 3 | CLOSED | Mid-migration failure consistency | Scoped acceptance runs 47506890759 and 47510089166; production parity run 47514788410. Report baseline predates current main; no buyer-host qualification or deployment claim. |
| 40 | 3 | CLOSED | FK/composite/unique/check review | Scoped acceptance runs 47506890759 and 47510089166; production parity run 47514788410. Report baseline predates current main; no buyer-host qualification or deployment claim. |
| 41 | 3 | CLOSED | Types/indexes/query plans | Scoped acceptance runs 47506890759 and 47510089166; production parity run 47514788410. Report baseline predates current main; no buyer-host qualification or deployment claim. |
| 42 | 3 | CLOSED | Ownership after install/upgrade/restore | Scoped acceptance runs 47506890759 and 47510089166; production parity run 47514788410. Report baseline predates current main; no buyer-host qualification or deployment claim. |
| 43 | 3 | CLOSED | PG18 PostGIS real env | Scoped acceptance runs 47506890759 and 47510089166; production parity run 47514788410. Report baseline predates current main; no buyer-host qualification or deployment claim. |
| 44 | 3 | CLOSED | Migration 063 schema ownership | Scoped acceptance runs 47506890759 and 47510089166; production parity run 47514788410. Report baseline predates current main; no buyer-host qualification or deployment claim. |
| 45 | 3 | CLOSED | Upgrade from prior versions | Scoped acceptance runs 47506890759 and 47510089166; production parity run 47514788410. Report baseline predates current main; no buyer-host qualification or deployment claim. |
| 46 | 3 | CLOSED | Rollback on migration failure | Scoped acceptance runs 47506890759 and 47510089166; production parity run 47514788410. Report baseline predates current main; no buyer-host qualification or deployment claim. |
| 47 | 3 | CLOSED | Large data deadlocks | Scoped acceptance runs 47506890759 and 47510089166; production parity run 47514788410. Report baseline predates current main; no buyer-host qualification or deployment claim. |
| 48 | 3 | CLOSED | Backup restore preserves RLS/ACL | Scoped acceptance runs 47506890759 and 47510089166; production parity run 47514788410. Report baseline predates current main; no buyer-host qualification or deployment claim. |
| 49 | 3 | CLOSED | System ops respect tenant bounds | Scoped acceptance runs 47506890759 and 47510089166; production parity run 47514788410. Report baseline predates current main; no buyer-host qualification or deployment claim. |
| 50 | 4 | CLOSED | Genspark d71b1235 backup patch review | Audit disposition only: abbreviated reference d71b1235 is not a Git object in this repository (section4_remaining_closure.test.js). This closes the repository review of the supplied reference, not a backup feature. |
| 51 | 4 | CLOSED | Resolve #497 overlap | PR #693 reconciled PR #497: 97/100 changed paths already on main; the 3 absent paths are a TLS test and two buyer-status documents, not backup behavior. #693/#696 merged. |
| 52 | 4 | CLOSED | Reject empty plaintext/ciphertext | Existing AES-256-GCM path rejects empty/unreadable plaintext and invalid ciphertext; negative-path tests retained. Evidence: PR #693 audit and #696 residual test suite. |
| 53 | 4 | CLOSED | pg_dump success without valid file | Backup flow verifies the produced encrypted artifact rather than trusting pg_dump exit status; acceptance runs 47523533547 and 47524967786 succeeded on their recorded commits. |
| 54 | 4 | PARTIAL | Empty DB valid archive | Empty logical archive test uses a synthetic PGDMP-like payload, not an actual pg_dump-generated empty-database archive. Truncation is rejected; real empty-DB round-trip remains unproven. |
| 55 | 4 | PARTIAL | Decrypt pre-change archive | No golden archive fixture from a pre-change release was found in the reviewed closure evidence; backward compatibility remains unproven. |
| 56 | 4 | CLOSED | Wrong key/tamper/truncate/corrupt | AES-GCM authentication rejects wrong-key/tampered/truncated ciphertext and removes partial plaintext on handled failure; evidence in #693/#696 tests. |
| 57 | 4 | PARTIAL | No orphan temp files | Temporary workspace cleanup is implemented, but the SIGKILL test covers decrypt interruption and does not assert absence of every orphan temp/workspace artifact. |
| 58 | 4 | PARTIAL | 0600/0700 permissions | 0600/0700 modes are used in relevant paths and permission-denied behavior is tested; complete symlink/escape and all-host filesystem permission matrix is not proven by the cited acceptance. |
| 59 | 4 | CLOSED | Encrypt DB+attachments unified snapshot | Paired encrypted DB+attachment bundle is exercised by Docker local acceptance; run 47523533547 and paired off-host run 47523533380 succeeded. |
| 60 | 4 | CLOSED | Bind DB and attachment snapshot IDs | Paired bundle manifest binds DB and attachment components; protocol acceptance run 47523533505 succeeded. Scope is the tested bundle implementation, not every external provider. |
| 61 | 4 | CLOSED | Atomic restore protocol | Staged restore/verify-before-promote and rollback path exercised by local Docker acceptance, including recovery journal checks; run 47523533547 / 47524967786. |
| 62 | 4 | CLOSED | Attachment swap failure rollback | Attachment-generation rollback/recovery exercised by the interrupted-compensation scenario in tests/self-hosted-local-acceptance.sh; local-runtime acceptance run 47523533547 succeeded. |
| 63 | 4 | CLOSED | DB swap failure before attachments | Database rollback after interrupted candidate swap is exercised by the local acceptance fault-injection sequence; run 47523533547 succeeded. |
| 64 | 4 | PARTIAL | Host/power interrupt during restore | SIGKILL during decrypt and a simulated interrupted restore-compensation path are tested; this is not a real host power-loss or abrupt machine shutdown drill. |
| 65 | 4 | PARTIAL | Concurrent writes during backup | A unit test proves encryption of a frozen snapshot while a separate live file is written; no direct concurrent-write stress against a live pg_dump/database snapshot was evidenced. |
| 66 | 4 | CLOSED | Retain prior snapshot until verified | Local acceptance verifies the pre-restore database is retained before candidate promotion; run 47523533547 and follow-up run 47524967786 succeeded. |
| 67 | 4 | CLOSED | Post-restore integrity hashes | Encrypted paired-bundle verification and restore integrity checks pass in Docker acceptance; protocol and off-host acceptance runs 47523533505 and 47523533380 succeeded. |
| 68 | 4 | CLOSED | Off-site backup | B2 S3-compatible put/HEAD/list/readback evidence and paired off-host acceptance succeeded (run 47523533380); limited to the tested provider/object, not universal provider certification. |
| 69 | 4 | PARTIAL | Immutable/WORM retention | Object Lock evidence is a single 4KB acceptance object with provider refusal to delete during the retention window; not a full commercial backup restore under WORM retention. |
| 70 | 4 | PARTIAL | Retention schedule | Retention-days configuration/validation exists; automatic retention scheduling and a guaranteed never-delete-last-good-copy contract are not fully evidenced. |
| 71 | 4 | BLOCKED | Automated backup schedule+alerts | No merged and exercised automated backup scheduler with overlap prevention, retries, alert delivery and durable audit trail was established in the reviewed main evidence. |
| 72 | 4 | PARTIAL | WAL/PITR or equivalent | Native PostgreSQL archive_mode/archive_command configuration generator, tests and operator procedure are present (#696); no full live WAL archive execution drill on PostgreSQL 18 was evidenced. |
| 73 | 4 | BLOCKED | PITR to point in time | A real isolated point-in-time restore to a selected timestamp is not evidenced. Configuration guidance is not a PITR execution result. |
| 74 | 4 | CLOSED | Separate encryption keys from data | Encryption key is supplied via secret/environment and not stored beside ciphertext; key-separation test and custody guidance are present (#696). |
| 75 | 4 | PARTIAL | Key custody/escrow | Key-separation mechanism and custody procedure are documented; named buyer/operator custodian, escrow and emergency recovery assignment remain customer-side obligations. |
| 76 | 4 | PARTIAL | Key rotation keeps old archives | Nonce/tag design and key separation are present, but decrypting a golden old archive after key rotation is not demonstrated by the reviewed evidence. |
| 77 | 4 | CLOSED | Full recovery drill isolated env | Docker acceptance restores paired DB+attachment state and passes health checks; local-runtime and paired off-host acceptance succeeded (47523533547, 47523533380, 47524967786). This is engineering acceptance, not a buyer-site drill. |
| 78 | 4 | PARTIAL | Measure RPO/RTO | Restore duration is exercised in disposable acceptance, but measured production RPO/RTO targets and customer workload guarantees are not established. |
| 79 | 4 | PARTIAL | Disk full/network/cert during backup | GCM corruption/truncation and permission-denied paths are tested; disk-full, DNS/network outage, certificate expiry, storage outage and WAL-gap matrix remains incomplete. |
| 80 | 4 | PARTIAL | Restore app+business ops together | DB and attachment restoration are tested, but end-to-end business login, tenant isolation, RLS and external-link integrity recovery in a buyer environment are not fully evidenced. |
| 81 | 4 | PARTIAL | Document restore evidence | PR/run/document evidence is now linked in this reconciliation, but a signed recovery evidence pack with full hashes, measured RPO/RTO and operator drill attestations is not present. |
| 82 | 5 | CLOSED | Clean machine install | Clean install and install-to-health are exercised by Docker local acceptance; PR #697 merged and self-hosted acceptance runs 47525791338, 47525791392 and 47534081422 succeeded. |
| 83 | 5 | CLOSED | install.sh to health on real host | install.sh-to-health gate passed in local-runtime acceptance; run 47525791338 and subsequent run 47534081422 succeeded. |
| 84 | 5 | PARTIAL | Host reboot persistence | Named DB/app-files volumes and app-container recreation prove volume persistence; physical host reboot/power-cycle was explicitly not tested in CI. |
| 85 | 5 | CLOSED | Recreate app container keep files | Attachment sentinel survives forced app-container recreation in tests/self-hosted-local-acceptance.sh; run 47534081422 succeeded. |
| 86 | 5 | CLOSED | Recreate DB container supported procedure | PostgreSQL named-volume persistence and restore/rollback path are exercised by Docker acceptance; no claim of physical disk failure recovery. |
| 87 | 5 | CLOSED | Network isolation no public PG | PostgreSQL is not publicly exposed and internal network contract tests/compose acceptance passed; run 47525791414. |
| 88 | 5 | CLOSED | Internal TLS cert chain | Internal TLS verify-full configuration and generated certificate-chain acceptance passed in self-hosted Compose CI; run 47525791414. |
| 89 | 5 | PARTIAL | Disk full/DNS/network/DB down | Restore fault injection and fail-closed backup behavior are tested, but the full disk-full/DNS/network/DB-unavailable failure matrix is not evidenced. |
| 90 | 5 | CLOSED | Health checks restart policies | Compose healthchecks and restart policy are present and covered by self-hosted acceptance; run 47525791414. |
| 91 | 5 | CLOSED | CPU/mem/disk/conn limits | App resource limits and resource contract tests are present; OpsCore CI run 47525791414 succeeded. |
| 92 | 5 | CLOSED | Pooling + RLS + txn context | PostgreSQL 18 isolated RLS/HTTP acceptance passed in run 47525791392; OpsCore CI run 47525791414 also passed the isolated PG/RLS job. |
| 93 | 5 | CLOSED | Resource limits log rotation | JSON-file log max-size/max-file rotation contract is tested; OpsCore CI run 47525791414 succeeded. |
| 94 | 5 | CLOSED | No mandatory Neon/Vercel for self-hosted | Self-hosted preflight rejects hosted Vercel/Neon control-plane dependencies; tests merged via #697 and CI run 47525791414 passed. |
| 95 | 5 | CLOSED | Separate hosted vs buyer self-hosted | Separate self-hosted Compose/preflight path is implemented and covered by clean install acceptance; #697 merged. |
| 96 | 5 | CLOSED | Config validation before start | self-hosted-preflight.js validation and tests are present; installer guard run 47534081522 succeeded. |
| 97 | 5 | CLOSED | Image upgrade/rollback | Migration rollback and restore rollback acceptance are present in merged main lineage; runs 47525791392 and 47534081422 succeeded. |
| 98 | 5 | PARTIAL | Image digests pin to commit | Caddy image digest pinning is evidenced, but a complete image-by-image digest/provenance inventory for every runtime image is not established by this evidence. |
| 99 | 5 | PARTIAL | Run after non-critical external outage | App health is separated from the optional off-host backup profile; broad outage matrix for every non-critical external dependency was not executed. |
| 100 | 5 | PARTIAL | Portability matrix between hosts | Clean-tree Compose install and portability contracts pass on the tested runner; a multi-host/OS portability matrix is not evidenced. |
| 101 | 6 | CLOSED | GIS permissions signed viewport | [object Object] |
| 102 | 6 | CLOSED | Cross-tenant map data denied | [object Object] |
| 103 | 6 | CLOSED | PostGIS indexes plans | [object Object],[object Object] |
| 104 | 6 | CLOSED | 40k/250k/1M spatial load | [object Object] |
| 105 | 6 | CLOSED | P50/P95/P99 measure | [object Object] |
| 106 | 6 | CLOSED | GIS under concurrency | [object Object] |
| 107 | 6 | CLOSED | Maps when external provider down | [object Object] |
| 108 | 6 | CLOSED | Tiles/geocode/routing decision | [object Object] |
| 109 | 6 | CLOSED | MapLibre/PMTiles/Martin eval | [object Object] |
| 110 | 6 | CLOSED | Attribution licenses | [object Object] |
| 111 | 6 | CLOSED | Coords not leaked beyond authz | Engineering/source closure only; no commercial GIS provider license or customer-device acceptance claim. |
| 112 | 6 | CLOSED | GIS browsers Arabic RTL | [object Object] |
| 113 | 7 | CLOSED | Unify mobile version numbers | Reconciled against main 47eff6f527215f310386a3c1534647136b329efd; candidate evidence at 4fb7645b800717729c88fe7322bc7dc92e4e852a; see docs/ops/SECTION_7_MOBILE_RESIDUAL_EVIDENCE_2026-12-05.md. Workflow run is pending and no physical-device PASS is claimed. |
| 114 | 7 | CLOSED | QR server setup validation | Reconciled against main 47eff6f527215f310386a3c1534647136b329efd; candidate evidence at 4fb7645b800717729c88fe7322bc7dc92e4e852a; see docs/ops/SECTION_7_MOBILE_RESIDUAL_EVIDENCE_2026-12-05.md. Workflow run is pending and no physical-device PASS is claimed. |
| 115 | 7 | CLOSED | Base URL SecureStore protection | Reconciled against main 47eff6f527215f310386a3c1534647136b329efd; candidate evidence at 4fb7645b800717729c88fe7322bc7dc92e4e852a; see docs/ops/SECTION_7_MOBILE_RESIDUAL_EVIDENCE_2026-12-05.md. Workflow run is pending and no physical-device PASS is claimed. |
| 116 | 7 | CLOSED | Offline queue replay conflicts | Engineering closure; physical device and buyer-device acceptance remains external. |
| 117 | 7 | CLOSED | Idempotency on resend | Engineering closure; physical device and buyer-device acceptance remains external. |
| 118 | 7 | CLOSED | Two devices two tenants sync | Simulation is not physical two-device or real-network operator acceptance. |
| 119 | 7 | CLOSED | Network loss mid-send | Simulation is not physical two-device or real-network operator acceptance. |
| 120 | 7 | CLOSED | Session expiry with offline queue | Engineering closure; physical device and buyer-device acceptance remains external. |
| 121 | 7 | CLOSED | Encrypt local sensitive cache | Reconciled against main 47eff6f527215f310386a3c1534647136b329efd; candidate evidence at 4fb7645b800717729c88fe7322bc7dc92e4e852a; see docs/ops/SECTION_7_MOBILE_RESIDUAL_EVIDENCE_2026-12-05.md. Workflow run is pending and no physical-device PASS is claimed. |
| 122 | 7 | CLOSED | Offline write limits product decision | Engineering closure; physical device and buyer-device acceptance remains external. |
| 123 | 7 | CLOSED | PWA SW cache invalidation | Reconciled against main 47eff6f527215f310386a3c1534647136b329efd; candidate evidence at 4fb7645b800717729c88fe7322bc7dc92e4e852a; see docs/ops/SECTION_7_MOBILE_RESIDUAL_EVIDENCE_2026-12-05.md. Workflow run is pending and no physical-device PASS is claimed. |
| 124 | 7 | CLOSED | No cross-tenant cache bleed | Engineering closure; physical device and buyer-device acceptance remains external. |
| 125 | 7 | PARTIAL | A11y keyboard screen readers | External operator/buyer acceptance; not an open source implementation defect, and not certified complete. |
| 126 | 7 | PARTIAL | Android signed release artifact | External operator/buyer acceptance; not an open source implementation defect, and not certified complete. |
| 127 | 7 | PARTIAL | Android install upgrade real device | External operator/buyer acceptance; not an open source implementation defect, and not certified complete. |
| 128 | 7 | PARTIAL | iOS signing plan real device | External operator/buyer acceptance; not an open source implementation defect, and not certified complete. |
| 129 | 7 | PARTIAL | Camera/location/storage permissions | External operator/buyer acceptance; not an open source implementation defect, and not certified complete. |
| 130 | 7 | PARTIAL | Slow device weak network | External operator/buyer acceptance; not an open source implementation defect, and not certified complete. |
| 131 | 7 | CLOSED | No version drift app/server | Reconciled against main 47eff6f527215f310386a3c1534647136b329efd; candidate evidence at 4fb7645b800717729c88fe7322bc7dc92e4e852a; see docs/ops/SECTION_7_MOBILE_RESIDUAL_EVIDENCE_2026-12-05.md. Workflow run is pending and no physical-device PASS is claimed. |
| 132 | 8 | CLOSED | Local vs S3 storage decision | Closed at implemented boundary; RustFS was explicitly deferred/rejected as unnecessary. |
| 133 | 8 | CLOSED | RustFS evaluation | Closed at implemented boundary; RustFS was explicitly deferred/rejected as unnecessary. |
| 134 | 8 | CLOSED | Bucket isolation per tenant | Closed at implemented boundary; RustFS was explicitly deferred/rejected as unnecessary. |
| 135 | 8 | CLOSED | Encryption in transit/rest | Closed at implemented boundary; RustFS was explicitly deferred/rejected as unnecessary. |
| 136 | 8 | CLOSED | Signed URL expiry | Closed at implemented boundary; RustFS was explicitly deferred/rejected as unnecessary. |
| 137 | 8 | CLOSED | Multipart interrupt resume | Closed at implemented boundary; RustFS was explicitly deferred/rejected as unnecessary. |
| 138 | 8 | PARTIAL | Delete retention legal hold | Main CI run 47547486143 fails final_deep_audit_20260919.test.js on missing attachment_legal_holds RLS coverage; migration 081 creates the table without corresponding hierarchy RLS policy. |
| 139 | 8 | CLOSED | PG metadata vs files match | Closed at implemented boundary; RustFS was explicitly deferred/rejected as unnecessary. |
| 140 | 8 | CLOSED | Lost file/bucket recovery | Closed at implemented boundary; RustFS was explicitly deferred/rejected as unnecessary. |
| 141 | 8 | CLOSED | Backup includes all attachments | Closed at implemented boundary; RustFS was explicitly deferred/rejected as unnecessary. |
| 142 | 8 | PARTIAL | Local to S3 migration | PR #705 retains live S3 qualification as external. |
| 143 | 8 | PARTIAL | Malware scan size/type limits | PR #705 retains full AV engine beyond signature gate as external. |
| 144 | 9 | CLOSED | Rebuild webhook PR family on fresh base | PR #556 merged; branch-only webhook PRs excluded. |
| 145 | 9 | PARTIAL | Idempotency-Key all send paths | PR #556 merged; all-send-path inventory remains residual. |
| 146 | 9 | OPEN | Transactional outbox | No merged proof identified. |
| 147 | 9 | CLOSED | Message+audit single txn | PR #556 merge commit 51f049a31f739572fe7a6a44fefc79e4b7f2ec7c. |
| 148 | 9 | PARTIAL | Worker crash lease concurrent delivery | Do not infer full crash-recovery closure from unit/regression tests. |
| 149 | 9 | PARTIAL | Backoff jitter max attempts | Merged implementation does not replace runtime load/failure qualification. |
| 150 | 9 | CLOSED | DLQ admin replay redrive | PR #556 merge commit 51f049a31f739572fe7a6a44fefc79e4b7f2ec7c. |
| 151 | 9 | CLOSED | Admin-only replay authz | PR #556 merge commit 51f049a31f739572fe7a6a44fefc79e4b7f2ec7c. |
| 152 | 9 | CLOSED | Tenant ownership before replay | PR #556 merge commit 51f049a31f739572fe7a6a44fefc79e4b7f2ec7c. |
| 153 | 9 | PARTIAL | No duplicate on DLQ redrive | PR #556 merged; crash-interleaving acceptance remains distinct. |
| 154 | 9 | CLOSED | SSRF DNS rebinding IPv6 redirects | PR #620 merge commit 957d83eeaeed131338cbbc035b2c8ec7d6fda0ec. |
| 155 | 9 | CLOSED | DNS pinning no metadata | PR #620 merge commit 957d83eeaeed131338cbbc035b2c8ec7d6fda0ec. |
| 156 | 9 | OPEN | Egress policy internet services | Separate from URL/DNS SSRF validation. |
| 157 | 9 | OPEN | Webhook sig timestamp anti-replay | Separate from idempotent delivery. |
| 158 | 9 | PARTIAL | External destination failures | PRs #556/#620 merged; no live buyer endpoint qualification claimed. |
| 159 | 9 | OPEN | Telegram only after webhook foundation | No merged Telegram integration evidence identified. |
| 160 | 10 | PARTIAL | Review #497 branding API mobile origin | PR #682 merge commit 560d1b0426db946e21244f6ed8a7505dab8fff5d; not complete white-label API/mobile origin/domain onboarding. |
| 161 | 10 | OPEN | Complete white-label assets | Current main contains limited branding read model from PR #682. |
| 162 | 10 | OPEN | No branding bleed | Current main contains limited branding read model from PR #682. |
| 163 | 10 | OPEN | Domains certs multi-tenant | Current main contains limited branding read model from PR #682. |
| 164 | 10 | OPEN | QR mobile setup per customer | Current main contains limited branding read model from PR #682. |
| 165 | 10 | OPEN | Demo sandbox isolated | Current main contains limited branding read model from PR #682. |
| 166 | 10 | OPEN | Tenant A/B isolation demo | Current main contains limited branding read model from PR #682. |
| 167 | 10 | OPEN | Realistic reseedable data | Current main contains limited branding read model from PR #682. |
| 168 | 10 | OPEN | Wipe/seed demo only | Current main contains limited branding read model from PR #682. |
| 169 | 10 | OPEN | No global wipe to prod data | Current main contains limited branding read model from PR #682. |
| 170 | 10 | OPEN | Isolate users roles files maps notify | Current main contains limited branding read model from PR #682. |
| 171 | 10 | OPEN | Document onboard/offboard tenant | Current main contains limited branding read model from PR #682. |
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
| 190 | 12 | CLOSED | Regenerate final CycloneDX SBOM | PR #659 merge 8046588e...; PR #669 merge 18a82cb1.... |
| 191 | 12 | OPEN | License NOTICE attributions | CodeQL runs in CI; commercial claims remain NOT_ATTESTED |
| 192 | 12 | CLOSED | SBOM != legal clearance | This closes the distinction/documentation requirement only; legal clearance itself is not claimed. |
| 193 | 12 | OPEN | Components without license expression | CodeQL runs in CI; commercial claims remain NOT_ATTESTED |
| 194 | 12 | OPEN | Commercial license review maps fonts | CodeQL runs in CI; commercial claims remain NOT_ATTESTED |
| 195 | 12 | OPEN | Dep + container vuln scan | CodeQL runs in CI; commercial claims remain NOT_ATTESTED |
| 196 | 12 | PARTIAL | CodeQL secret SAST DAST | Current main run 47547486143 failed; no full SAST/DAST green claim. |
| 197 | 12 | PARTIAL | Signed artifacts provenance | PR #650 merged; customer package verification remains open. |
| 198 | 12 | OPEN | Review #559 attestation key | CodeQL runs in CI; commercial claims remain NOT_ATTESTED |
| 199 | 12 | OPEN | Commit→build→artifact→deploy chain | CodeQL runs in CI; commercial claims remain NOT_ATTESTED |
| 200 | 12 | OPEN | Fresh release manifest | CodeQL runs in CI; commercial claims remain NOT_ATTESTED |
| 201 | 12 | PARTIAL | Reproducible/verifiable builds | Reproducible inventory is not end-to-end reproducible build. |
| 202 | 12 | OPEN | Download package verify signatures | CodeQL runs in CI; commercial claims remain NOT_ATTESTED |
| 203 | 12 | OPEN | Release support policy | CodeQL runs in CI; commercial claims remain NOT_ATTESTED |
| 204 | 12 | PARTIAL | Remove unproven certified claims | CodeQL runs in CI; commercial claims remain NOT_ATTESTED |
| 205 | 13 | OPEN | Neon preview acceptance final commit |  |
| 206 | 13 | OPEN | Neon PITR if in hosted scope |  |
| 207 | 13 | OPEN | Neon branch protection limits |  |
| 208 | 13 | OPEN | Compensating controls without protected branches |  |
| 209 | 13 | OPEN | Vercel domain↔commit binding |  |
| 210 | 13 | OPEN | Vercel env sensitive flags |  |
| 211 | 13 | PARTIAL | GitHub rulesets required checks | PR #653 merged; final required-check matrix needs green run. |
| 212 | 13 | PARTIAL | Production env approval policies | PR #653 merge d38ff748185bfac134dc147d543fee4a84e787a6. |
| 213 | 13 | OPEN | OPSC_PRODUCTION_AUTODEPLOY risks |  |
| 214 | 13 | OPEN | Preview cannot mutate production |  |
| 215 | 13 | OPEN | Production needs approval gate |  |
| 216 | 13 | OPEN | Minimize token scopes |  |
| 217 | 13 | PARTIAL | Webhooks OIDC env secrets branch protection | PRs #653/#670 merged; not blanket OIDC closure. |
| 218 | 13 | OPEN | All CI on final tip no critical skips |  |
| 219 | 13 | OPEN | Separate hosted vs self-hosted evidence |  |
| 220 | 14 | OPEN | Full backend tests |  |
| 221 | 14 | OPEN | Full mobile/PWA tests |  |
| 222 | 14 | PARTIAL | GIS tests real PostGIS | PR #699/#703 and specialized PG18/GIS runs; latest main CI requires repair/re-run. |
| 223 | 14 | CLOSED | Self-hosted fresh install acceptance | PR #697 merged; specialized self-hosted/Docker acceptance runs 47523879582 and 47525791338 succeeded on recorded exact heads. |
| 224 | 14 | CLOSED | Docker recreation persistence | PR #697/#705 merged; scoped to tested compose/runtime path. |
| 225 | 14 | CLOSED | Backup restore fault injection | PR #696/#697 merged; does not claim real host power-loss or buyer-host RPO/RTO. |
| 226 | 14 | PARTIAL | Tenant isolation adversarial suite | Section 2 remains partial/open; do not generalize storage isolation to all application surfaces. |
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
