# Team 2 — Backup, Disaster Recovery, Self-hosted Runtime & Storage
## Live reconciliation against main — 2026-12-06

**Audit baseline:** `main` at `90d6e3cef73664065dd0ba24869219af73395e86`  
**Audit branch:** `audit/team2-final-evidence-refresh-20261206`  
**Scope:** 50–100, 132–143, 205–206, 222–226, 232–235.  
**Governance:** This report does not modify `docs/baseline/closure/UNIFIED_CLOSURE_LEDGER_242.json` or its Markdown companion. No schema, migration, RLS, production data, or production backup secret was changed during this audit.

## Executive verdict

The repository already contains substantially more implementation than the central ledger currently records. Sections 4, 5 and 8 have merged implementation and CI evidence. Do not replay their old branches or merge their divergent histories.

The audit baseline was `90d6e3cef73664065dd0ba24869219af73395e86`. On this exact SHA, OpsCore CI run #47616415023 and CodeQL run #47616414977 completed successfully; self-hosted Compose fresh-DB acceptance passed. Vercel workflow run #47616414988 passed source verification and deploy-bound PostgreSQL/RLS/HTTP acceptance, but its actual `deploy` job was skipped. A subsequent exact-main Neon Preview acceptance run #47628710585 passed migration application, migration-ledger verification, HTTP commercial acceptance, temporary HMAC-key cleanup, and test-data cleanup. The separate Production Neon PITR historical probe in run #47628710585 remained waiting. Current main subsequently advanced to `c9e6373963ff70c40bf101cb086a326275c5b4e0` with migration 082. On that latest head, OpsCore CI #47629567923 and CodeQL #47629567764 passed; Demo migration run #47629567811 validated the dedicated Neon Demo branch and dry-run plan, but the explicit write-confirmation step and all apply/HMAC/HTTP steps were skipped. Vercel run #47629567813 was pending at this refresh. This documentation refresh is rebuilt on the latest head.

**What is proven:** Docker clean install, real paired local DB+attachment backup/restore, attachment persistence after app-container recreation, restore rollback under injected failure, PostgreSQL 18/PostGIS/pgvector acceptance, a standalone encrypted PostgreSQL database backup uploaded to B2 with Object Lock/readback/decrypt/restore, a real disposable PostgreSQL 18.7 WAL archive + timestamp-targeted PITR drill with measured simulated RPO and restore RTO, and Neon Preview migration/HTTP acceptance on predecessor SHA `90d6e3cef73664065dd0ba24869219af73395e86` (run #47628710585); latest main subsequently advanced with migration 082, which has not yet been re-applied and accepted on that head.

**What is not proven:** a real customer-owned offsite destination for the *paired database+attachments bundle*, a buyer-hosted WAL/PITR recovery drill, buyer VPS/hardware acceptance, customer key custody, certified production RPO/RTO, or full antivirus-engine scanning. The B2 paired-bundle workflow is merged but intentionally not executed until a one-object write is explicitly authorized.

## 1. Merged implementation reused — no old branch-history merge

| PR | Merged SHA | Reused capability |
|---|---|---|
| #627 | `0eadfceaf1925fb08619a526895a2682fe0ee363` | Scheduled encrypted PostgreSQL 18 backup to B2; versioned object readback; Object Lock; decrypt and disposable restore |
| #668 | `ae783637c0d0228041a8be85ca7ab3942977e6cd` | Coordinated DB + attachment restore staging, switch, health gate and rollback |
| #693 | `fb8c8e0342042fd4522cf9e0d1b1757d4517e702` | Section 4 backup/DR audit and compatibility/negative-test work |
| #696 | `b77be60c50f104925bdf72e4cfcc05b4970292c9` | Empty logical archive, SIGKILL/fault test, concurrent snapshot, native WAL/PITR config contract and custody controls |
| #697 | `47eff6f527215f310386a3c1534647136b329efd` | Section 5 self-hosted runtime/preflight/network/log/resource/clean-install closure |
| #705 | `bc57deb62a743989ab8f1ed50d9af3019338ef53` | Section 8 storage/attachment tenant-isolation, integrity, multipart, legal-hold and malware-signature controls |
| #722 | `3e28b75f09de3d709388e65ed8124b303cc60008` | Current-main bounded startup behavior in PostgreSQL HTTP acceptance test |
| #723 | `c9df426dd2358a3d052359bfb01aed5b6462f5ae` | Team 2 live reconciliation report; exact-head item 226 acceptance evidence |
| #727 | `1e6351760efe58c9c0d18cc6429fdcb6cc0b9b3b` | Real PostgreSQL 18 WAL archive, physical base backup and timestamp-targeted PITR integration test with simulated RPO/RTO artifact |
| #728 | `563fd364ccc947c7a607c5e191bdd44694653297` | Manual-only Backblaze B2 paired DB+attachments external acceptance workflow; exact confirmation required before remote write |

Historical branches such as `feat/offhost-s3-object-lock-recovery-20261130`, `feat/self-hosted-paired-offhost-backup-20261130`, `chore/disaster-recovery-acceptance-20261201`, `feat/self-hosted-backup-schedule-alerting-20261201`, and the old Section 4/5 closure branches are divergent from current main. Their relevant implementation is already represented by the merged PRs and current-main files. They were inspected with compare-commits and were not merged wholesale.

## 2. Current runtime evidence

### 2.1 Docker clean install + paired restore

Workflow run [#47610245396](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/47610245396), PR #722 head `a2a82f4365bdd57021c06f6e4f80f728798d467e`, ran:

- clean Docker Compose install and health gate;
- PostgreSQL database dump and authenticated AES-256-GCM paired bundle;
- actual staged restore into disposable PostgreSQL;
- health verification after restore;
- app container recreation after writing an attachment-volume sentinel;
- verification that the attachment remained present and was included in the paired backup;
- injected restore failure and confirmation that the previous DB and attachment generation became active again.

The log recorded `RESTORE_RTO_MILLISECONDS 17334` and `17076` in two successful restore cycles. These are disposable CI measurements, **not buyer RTO certification**. The run ended with `PASS: real Compose install, health, pg_dump verification, staged restore, retained rollback DB, and data recovery`.

Post-merge run [#47611847403](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/47611847403) also passed `verify` and `self-hosted-compose-fresh-db-acceptance` on the merge SHA.

### 2.2 PostgreSQL 18 / PostGIS / pgvector

The S3–S5 acceptance job in run #47610245396 passed its real PostgreSQL 18 + PostGIS + pgvector migration, RLS and restore-drill job. The isolated Neon preview and historical production PITR probe jobs in that run were skipped; those skips are not acceptance evidence.

### 2.3 Off-host paired bundle protocol

Workflow run [#47523533380](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/47523533380) passed the paired-offhost acceptance job. Its output explicitly labels the result:

- `qualification: LOCAL_S3_PROTOCOL_ONLY`;
- remote readback and remote download: PASS;
- paired bundle SHA-256 recorded;
- restored attachment entries: 2;
- PostgreSQL 18 disposable target;
- bucket versioning: `NOT_TESTED_LOCAL_PROTOCOL_ONLY`;
- PostGIS version in this local protocol artifact: null;
- RPO/RTO scope excludes the application health gate.

This proves the paired-bundle protocol against a local loopback S3 emulator, **not** an independent cloud account, cloud durability, customer bucket versioning, Object Lock, or failure-domain independence.

### 2.4 Scheduled B2 encrypted PostgreSQL backup

Workflow run [#47221894811](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/47221894811) completed successfully on source commit `c84b8ff0d94f8a4051e772899071b76adce7b3ee`:

- AES-256-GCM encrypted PostgreSQL 18 backup;
- B2 versioning and Object Lock preflight;
- versioned object upload and exact-version readback;
- local/remote SHA-256 equality;
- remote decrypt and pg_restore-list validation;
- full disposable PostgreSQL 18 restore drill;
- 139 restored tables, 9,749 rows, 78 migration-ledger rows;
- Governance retention set to 35 days.

The evidence explicitly sets `productionRpoRto: NOT_CERTIFIED`. This is a real provider-backed **database-only** backup proof. It does not establish that the paired attachments+database bundle was uploaded and restored from a customer-owned offsite provider.

### 2.5 Self-hosted PostgreSQL 18 WAL archive + point-in-time recovery

PR #727 added the test script tests/self-hosted-wal-pitr-acceptance.sh and a dedicated PostgreSQL 18 workflow. The test was executed on the merged main code-bearing SHA 1e6351760efe58c9c0d18cc6429fdcb6cc0b9b3b in run [#47614911046](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/47614911046); evidence artifact [#15972808299](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/47614911046/artifacts/15972808299).

- PostgreSQL source and restored instance: 18.7.
- Physical pg_basebackup: PASS.
- Native WAL archive: PASS; archived segment 16 MiB.
- Timestamp-targeted recovery and promotion: PASS.
- Pre-target marker restored: 1; post-target marker excluded: 0.
- Simulated RPO interval: 358 ms.
- Disposable-container restore RTO: 1,274 ms.
- Result explicitly retains productionRpoRto: NOT_CERTIFIED.

This closes the in-repository WAL/PITR implementation and test path. It does not prove buyer-hosted archive durability, customer-owned offsite WAL destination, customer-site recovery, or production RPO/RTO.

### 2.6 Live B2 paired-bundle acceptance gate

PR #728 merged the manual workflow Self-hosted paired backup — live B2 acceptance. Its PR validation, OpsCore CI, CodeQL and Vercel checks passed; the external paired-b2-acceptance job was intentionally skipped. It will use only synthetic PostgreSQL 18 + PostGIS 3.7 data and synthetic attachment files, upload one paired encrypted bundle to the configured B2 test prefix, verify versioning/Governance Object Lock, read back and hash-compare the exact object, decrypt, restore the database and attachments, and verify the synthetic records. Retention is one day; no delete is attempted.

The external job is gated to main and requires the exact manual input I_AUTHORIZE_ONE_PAIRED_B2_PROBE_WRITE. No new B2 paired-bundle object has been written by this audit. The existing B2 proof remains database-only (run #47221894811). Separately, run #46947927235 uploaded only a 4 KiB `/dev/urandom` probe, confirmed GOVERNANCE retention and SHA-256 readback, and observed deletion blocked for 24 hours; it did not create an encrypted database backup, include attachments, or perform a restore. It is provider/Object-Lock connectivity evidence only, not backup acceptance.

## 3. Item-by-item disposition

Status meanings: **CLOSED-IN-REPO** = implementation/test evidence exists on main or a merged PR; **PARTIAL** = engineering path exists but a named test/operational condition remains; **BLOCKED-EXTERNAL** = requires buyer/provider/hosted environment or customer decision not available to this audit.

| Item(s) | Disposition | Evidence / boundary |
|---|---|---|
| 50 | BLOCKED-TRACEABILITY | Historical short SHA `d71b1235` is not addressable in this repository; no patch can be safely applied or closed without a full SHA/PR reference. |
| 51 | CLOSED-IN-REPO | #497 is closed unmerged; encrypted backup and relevant implementation are present on main. No reimplementation required. |
| 52–53 | CLOSED-IN-REPO | Empty/unreadable input and invalid/empty artifact checks in encrypted backup path and tests. |
| 54–58 | CLOSED-IN-REPO | Empty logical archive, corruption/wrong-key/truncation, interrupted decrypt, temporary-workspace and permission controls covered by Section 4 residual tests. |
| 59–60 | CLOSED-IN-REPO | Paired `opscore.self-hosted-backup-bundle.v1` manifest authenticates database and attachment payload together. |
| 61–67 | CLOSED-IN-REPO | Coordinated staging/switch/rollback and integrity verification implemented; #668 and paired restore tests cover rollback boundaries. |
| 68–69 | PARTIAL | Standalone encrypted PostgreSQL B2 upload/readback/restore is proven (#47221894811). PR #728 adds a real paired DB+attachments B2 workflow, but its external job was skipped pending the exact one-object write authorization; buyer-owned bucket qualification remains outstanding. |
| 70–71 | PARTIAL | Retention, scheduler/watchdog and alerting implementation exists. Buyer installation, service enablement, real schedule execution and operational alert destination still require operator acceptance. |
| 72 | CLOSED-IN-REPO | PostgreSQL 18.7 native WAL archive was produced and consumed by the merged real integration test on main; 16 MiB archived segment and artifact #15972808299. Buyer-owned offsite WAL destination remains external. |
| 73 | PARTIAL | Timestamp-targeted PITR and promotion passed on disposable PostgreSQL 18.7; simulated RPO 358 ms and restore RTO 1,274 ms. Buyer-hosted recovery and production RPO/RTO remain unproven. |
| 74 | CLOSED-IN-REPO | Encryption key is supplied separately from ciphertext and is not embedded beside the backup artifact. |
| 75 | BLOCKED-OPERATIONAL | Key custody document exists, but buyer must name key owner, emergency unlock/escrow and rotation operator and prove recovery of the offline key copy. |
| 76 | CLOSED-IN-REPO | Key separation/rotation compatibility behavior and negative decryption tests are present. Buyer key-retirement policy remains operational. |
| 77 | PARTIAL | Paired DB+attachment restore, application health and rollback pass in CI; full buyer-site recovery drill remains outstanding. |
| 78 | PARTIAL | CI RTO samples are recorded; production RPO/RTO are explicitly not certified. |
| 79 | PARTIAL | GCM corruption, interrupted decrypt/upload and permission failures are tested; complete disk-full, network-loss, certificate-expiry, storage-outage and WAL-gap matrix is not demonstrated. |
| 80–81 | PARTIAL | Tenant/restore tests and evidence artifacts exist; complete buyer business-flow recovery and signed customer recovery evidence are outstanding. |
| 82–83 | CLOSED-IN-REPO | Clean Compose installation and application health gate passed. |
| 84 | PARTIAL | Named-volume persistence and container recreation are proven; physical host reboot/power-loss persistence is not. |
| 85–86 | CLOSED-IN-REPO | App attachment volume and PostgreSQL data volume are named persistent volumes; app recreation and restore paths are tested. |
| 87–88 | CLOSED-IN-REPO | Internal-only DB network exposure and verify-full TLS contracts are implemented and tested. |
| 89 | PARTIAL | Restore/crypto fault handling exists; all host/network/DNS/disk failure modes are not yet exercised. |
| 90–99 | CLOSED-IN-REPO | Health/restart policy, resource/log limits, hosted-vs-self-hosted separation, preflight, upgrade/rollback and pinned-image contracts are covered by Section 5 implementation/tests. |
| 100 | PARTIAL | Compose portability is covered; cross-hardware/multi-host customer portability matrix has not been measured. |
| 132–141 | CLOSED-IN-REPO | Section 8 storage decisions, tenant isolation, transport/storage controls, attachment integrity, multipart resume, legal hold/purge and paired-backup presence are covered by #705 and current tests. |
| 142 | PARTIAL | S3 adapter and protocol tests exist; live migration against the buyer's actual S3-compatible bucket remains external. |
| 143 | PARTIAL | File size/type and PE/ELF signature rejection exist; this is not a full antivirus engine scan. |
| 205 | PARTIAL | Neon Preview migration and HTTP acceptance passed against `br-muddy-pine-bbrexgxx` / `opscore_acceptance` on predecessor main SHA `90d6e3cef73664065dd0ba24869219af73395e86` in #47628710585: migration apply and ledger/hash verification passed; HTTP commercial acceptance passed (3/3 tests); ephemeral tenant HMAC key cleanup passed; postcheck showed 0 remaining users and 0 synthetic throttle rows. However, main subsequently advanced to `c9e6373963ff70c40bf101cb086a326275c5b4e0`, adding migration 082. The exact-head Demo migration run #47629567811 passed branch validation and dry-run only; explicit write confirmation was skipped, so migration apply, HMAC/RLS verification and HTTP acceptance did not run on the latest head. A separate read-only owner query against `br-muddy-pine-bbrexgxx` / `opscore_acceptance` returned `migration_082_applied=false`; no exact-SHA Vercel deployment was found. Do not close item 205 until latest-head Preview apply/ledger/HTTP acceptance passes. |
| 206 | BLOCKED-EXTERNAL | Existing `PRODUCTION_PRIMARY_RESTORE_PROOF.json` is explicitly superseded. A current snapshot request against the production primary at `2026-12-06T05:15:00Z` was rejected by Neon with `snapshots limit exceeded`; the only listed manual snapshot is from `2026-11-19`, and the existing restore branch points to that historical snapshot. Current hosted PITR proof for the present state/window is therefore not established. |
| 222 | CLOSED-IN-REPO | GIS spatial concurrency gate passed in run #47611301316 against PostgreSQL 18 + PostGIS. |
| 223 | CLOSED-IN-REPO | Clean self-hosted Docker install and fresh database acceptance passed in #47610245396 and post-merge OpsCore CI. |
| 224 | CLOSED-IN-REPO | Attachment sentinel survived app container recreation; named DB/files volumes are in Compose. |
| 225 | CLOSED-IN-REPO | Restore fault injection and rollback to previous DB + attachment generation passed in Docker acceptance. |
| 226 | CLOSED-IN-REPO | Isolated PostgreSQL tenant/RLS and HTTP commercial acceptance passed on the current-main-derived report head in run #47612682235 and the deploy-bound acceptance run in #47612205768. The earlier cleanup failure `TENANT_CONTEXT_SIGNING_KEY_REQUIRED` from #47611289145 was not reproduced and is superseded by these successful exact-head runs. No RLS/schema change was made by Team 2. |
| 232 | BLOCKED-EXTERNAL | Requires buyer-owned VPS and real environment credentials/permissions; unavailable to this audit. SentinelX host inventory returned zero enrolled hosts, so no buyer VPS is currently reachable through the connected host-management plane. |
| 233–234 | PARTIAL | In-repository install/restore and business-flow boundaries exist; customer-perspective upgrade/restore and real device/business E2E remain to be executed at buyer site. |
| 235 | BLOCKED-EXTERNAL | Requires measured minimum/recommended hardware acceptance on the buyer's actual host. |

## 4. External acceptance requirements

1. **Buyer VPS:** customer-provided host, OS/kernel, CPU/RAM/disk/IOPS, Docker Engine and Compose versions, network/TLS/DNS access, and authorized maintenance window.
2. **Paired offsite destination:** customer-owned S3-compatible bucket/account with versioning and Object Lock enabled; independent credentials/role; no delete, retention-bypass or bucket-admin privileges; real upload, exact-version readback, full download, decrypt and restore of the paired DB+attachments bundle. PR #728 supplies the gated B2 test harness; it has not yet been run against the B2 bucket pending explicit one-object authorization.
3. **WAL/PITR:** customer-owned durable/offsite WAL destination, buyer-hosted archive continuity and recovery drill, plus production RPO/RTO measurement. The disposable PostgreSQL 18.7 base backup, WAL archive, selected timestamp recovery, isolated restore, simulated RPO and measured restore RTO are now proven in run #47614911046.
4. **Key custody:** buyer-designated owner, offline escrow/dual-control procedure, rotation operator, old-archive decrypt test after rotation, and controlled retirement of old keys. Do not send keys through chat or commit them.
5. **Hardware and host resilience:** host reboot/power-loss test, disk pressure/failure, network interruption, certificate expiry, storage outage, and recovery timing on actual buyer hardware.
6. **Antivirus:** customer-approved full scanning engine/policy if full AV is a contractual requirement; the current PE/ELF signature gate is not full AV.
7. **Hosted Neon:** item 205 remains PARTIAL. Neon Preview migration/ledger/HTTP acceptance and cleanup passed on predecessor SHA `90d6e3cef73664065dd0ba24869219af73395e86` in #47628710585, but main advanced to `c9e6373963ff70c40bf101cb086a326275c5b4e0` with migration 082 and no latest-head Preview acceptance has been recorded. A Vercel deployment for the latest SHA is also absent. For item 206, the production snapshot-capacity constraint must be resolved by the Neon project owner without deleting the existing restore point, then a new timestamped snapshot and isolated restore must be executed for the present primary state. Historical superseded proof is not sufficient.
8. **Team 1 dependency:** item 226 is now CLOSED-IN-REPO after exact-head tenant/RLS and HTTP acceptance passed in #47612682235 and deploy-bound acceptance #47612205768. Team 2 made no RLS/schema/migration changes; future changes in those areas still require Team 1 coordination.

## 5. Three-platform connectivity and current state

- **GitHub:** repository read/write access was available. PRs #722, #723, #727, #728 and #729 are merged. Latest main is `c9e6373963ff70c40bf101cb086a326275c5b4e0`; OpsCore CI #47629567923 and CodeQL #47629567764 passed. Demo migration run #47629567811 passed branch validation/dry-run only; the write-confirmation and apply/HTTP steps were skipped. Neon Preview HTTP acceptance #47628710585 passed on predecessor SHA `90d6e3cef73664065dd0ba24869219af73395e86`. WAL/PITR passed on code-bearing main `1e6351760efe58c9c0d18cc6429fdcb6cc0b9b3b` in #47614911046. The paired B2 external write remains unrun.
- **Neon:** connected read-only inspection found the `opscore-production` primary branch ready and the separate `opscore-acceptance` project ready. Neon Preview migration/ledger/HTTP acceptance passed on predecessor main SHA `90d6e3cef73664065dd0ba24869219af73395e86` in #47628710585. The acceptance branch `br-muddy-pine-bbrexgxx` / `opscore_acceptance` does not yet contain migration 082 (`migration_082_applied=false` on a read-only owner query), and the latest-main Demo migration run #47629567811 skipped write/apply/HTTP. Production data was not mutated.
- **Vercel:** project `opscore-platform` is connected. Latest READY production deployment still points to `9bdaf1e2f95bd9d65cd767372fe5df505d249b9b`; querying deployments for exact SHA `90d6e3cef73664065dd0ba24869219af73395e86` returned zero. Vercel workflow for latest main SHA `c9e6373963ff70c40bf101cb086a326275c5b4e0` ended `cancelled` (#47629567813); no exact-SHA deployment record was found. Project metadata reports `live: false` and no custom domains. No production deployment or environment variable was changed.

## 6. Ledger integrity warning

The central 242-item ledger on latest main `c9e6373963ff70c40bf101cb086a326275c5b4e0` still declares its `main` field as `593e6a175d7eaa8b3a5097099e1d771c85049231` and reports 77 CLOSED / 26 PARTIAL / 64 OPEN / 75 BLOCKED. Its item rows are not synchronized with current evidence: items 50–100 still carry generic blocked reasons despite merged implementation and passing workflows; items 142–143 are marked CLOSED although buyer-bucket migration and full AV remain external; items 205–206 remain BLOCKED despite predecessor-SHA Neon Preview acceptance for 205 and the still-unresolved current-head/production-PITR boundaries; items 222–226 remain BLOCKED despite passing PostGIS, clean-install, persistence, restore-fault and tenant/RLS acceptance evidence. This report intentionally leaves the central ledger untouched per the Team 2 instruction; its owner should rebind it separately using the evidence above.

## 7. Final decision

**Engineering implementation is substantially closed in-repo; commercial/customer acceptance is not fully closed.** This scope contains 74 item IDs: 51 CLOSED-IN-REPO, 18 PARTIAL, and 5 blocked (item 50 traceability; item 75 operational; items 206, 232 and 235 external). Therefore 23 items remain not fully closed. These counts do not mean buyer acceptance is complete. Do not mark the entire Team 2 scope CLOSED until the external requirements in section 4 are evidenced. No stale branch was merged, no production data or secrets were changed, and no buyer/hardware/offsite result is fabricated.
