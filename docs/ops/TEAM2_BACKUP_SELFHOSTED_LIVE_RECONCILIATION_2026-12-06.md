# Team 2 — Backup, Disaster Recovery, Self-hosted Runtime & Storage
## Live reconciliation against main — 2026-12-06

**Audit baseline:** `main` at `3e28b75f09de3d709388e65ed8124b303cc60008`  
**Audit branch:** `audit/team2-backup-selfhosted-live-closure-20261206`  
**Scope:** 50–100, 132–143, 205–206, 222–226, 232–235.  
**Governance:** This report does not modify `docs/baseline/closure/UNIFIED_CLOSURE_LEDGER_242.json` or its Markdown companion. No schema, migration, RLS, production data, or production backup secret was changed during this audit.

## Executive verdict

The repository already contains substantially more implementation than the central ledger currently records. Sections 4, 5 and 8 have merged implementation and CI evidence. Do not replay their old branches or merge their divergent histories.

The latest main SHA is `3e28b75f09de3d709388e65ed8124b303cc60008`. PR #722 was rebuilt from the exact preceding main (`8029a4c0394a433e3bade9c8b243765b994b26fa`), changed only the PostgreSQL commercial acceptance HTTP test, passed its required PR checks, and was squash-merged. Post-merge OpsCore CI, self-hosted Compose fresh-DB acceptance, CodeQL, Push-on-main and the Vercel deployment workflow all passed on the merge SHA.

**What is proven:** Docker clean install, real paired local DB+attachment backup/restore, attachment persistence after app-container recreation, restore rollback under injected failure, PostgreSQL 18/PostGIS/pgvector acceptance, and a standalone encrypted PostgreSQL backup uploaded to B2 with Object Lock, remote readback, decrypt and disposable PostgreSQL 18 restore.

**What is not proven:** a real customer-owned offsite destination for the *paired database+attachments bundle*, a customer-hosted WAL/PITR recovery drill, buyer VPS/hardware acceptance, customer key custody, certified production RPO/RTO, or full antivirus-engine scanning.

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

## 3. Item-by-item disposition

Status meanings: **CLOSED-IN-REPO** = implementation/test evidence exists on main or a merged PR; **PARTIAL** = engineering path exists but a named test/operational condition remains; **BLOCKED-EXTERNAL** = requires buyer/provider/hosted environment or customer decision not available to this audit.

| Item(s) | Disposition | Evidence / boundary |
|---|---|---|
| 50 | CLOSED-IN-REPO (unresolvable source) | Historical short SHA `d71b1235` is not addressable in this repository; no patch can be safely applied without a full SHA/PR reference. |
| 51 | CLOSED-IN-REPO | #497 is closed unmerged; encrypted backup and relevant implementation are present on main. No reimplementation required. |
| 52–53 | CLOSED-IN-REPO | Empty/unreadable input and invalid/empty artifact checks in encrypted backup path and tests. |
| 54–58 | CLOSED-IN-REPO | Empty logical archive, corruption/wrong-key/truncation, interrupted decrypt, temporary-workspace and permission controls covered by Section 4 residual tests. |
| 59–60 | CLOSED-IN-REPO | Paired `opscore.self-hosted-backup-bundle.v1` manifest authenticates database and attachment payload together. |
| 61–67 | CLOSED-IN-REPO | Coordinated staging/switch/rollback and integrity verification implemented; #668 and paired restore tests cover rollback boundaries. |
| 68–69 | PARTIAL | B2 Object Lock/readback is proven for standalone encrypted PostgreSQL backup; paired DB+attachments external provider qualification is not. |
| 70–71 | PARTIAL | Retention, scheduler/watchdog and alerting implementation exists. Buyer installation, service enablement, real schedule execution and operational alert destination still require operator acceptance. |
| 72 | PARTIAL | Native PostgreSQL archive_mode/archive_command/restore_command configuration contract and tests exist; no live customer WAL archive stream was demonstrated. |
| 73 | BLOCKED-EXTERNAL | Actual self-hosted recovery to a selected timestamp on a real isolated customer target has not been executed. |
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
| 205 | PARTIAL | The Neon `acceptance-clean-security-2026-11-22` branch is ready on PostgreSQL 18.7 with PostGIS 3.6.4, pgvector 0.8.7, 139 public tables, 138 RLS-enabled/forced tables, and an `opscore_runtime` role with neither superuser nor BYPASSRLS; a no-tenant-context read returned zero visible organizations. Migration `081a_attachment_legal_holds_signed_rls.sql` is recorded as applied on 2026-12-05. However, no Vercel deployment was found for this branch and no current commit-bound preview HTTP acceptance was proven. |
| 206 | BLOCKED-EXTERNAL | Existing `PRODUCTION_PRIMARY_RESTORE_PROOF.json` is explicitly superseded. A current snapshot request against the production primary at `2026-12-06T05:15:00Z` was rejected by Neon with `snapshots limit exceeded`; the only listed manual snapshot is from `2026-11-19`, and the existing restore branch points to that historical snapshot. Current hosted PITR proof for the present state/window is therefore not established. |
| 222 | CLOSED-IN-REPO | GIS spatial concurrency gate passed in run #47611301316 against PostgreSQL 18 + PostGIS. |
| 223 | CLOSED-IN-REPO | Clean self-hosted Docker install and fresh database acceptance passed in #47610245396 and post-merge OpsCore CI. |
| 224 | CLOSED-IN-REPO | Attachment sentinel survived app container recreation; named DB/files volumes are in Compose. |
| 225 | CLOSED-IN-REPO | Restore fault injection and rollback to previous DB + attachment generation passed in Docker acceptance. |
| 226 | CLOSED-IN-REPO | Isolated PostgreSQL tenant/RLS and HTTP commercial acceptance passed on the current-main-derived report head in run #47612682235 and the deploy-bound acceptance run in #47612205768. The earlier cleanup failure `TENANT_CONTEXT_SIGNING_KEY_REQUIRED` from #47611289145 was not reproduced and is superseded by these successful exact-head runs. No RLS/schema change was made by Team 2. |
| 232 | BLOCKED-EXTERNAL | Requires buyer-owned VPS and real environment credentials/permissions; unavailable to this audit. |
| 233–234 | PARTIAL | In-repository install/restore and business-flow boundaries exist; customer-perspective upgrade/restore and real device/business E2E remain to be executed at buyer site. |
| 235 | BLOCKED-EXTERNAL | Requires measured minimum/recommended hardware acceptance on the buyer's actual host. |

## 4. External acceptance requirements

1. **Buyer VPS:** customer-provided host, OS/kernel, CPU/RAM/disk/IOPS, Docker Engine and Compose versions, network/TLS/DNS access, and authorized maintenance window.
2. **Paired offsite destination:** customer-owned S3-compatible bucket/account with versioning and Object Lock enabled; independent credentials/role; no delete, retention-bypass or bucket-admin privileges; real upload, exact-version readback, full download, decrypt and restore of the paired DB+attachments bundle.
3. **WAL/PITR:** customer-managed durable WAL destination, base-backup procedure, tested archive continuity, selected recovery timestamp, isolated restore target and measured RPO/RTO.
4. **Key custody:** buyer-designated owner, offline escrow/dual-control procedure, rotation operator, old-archive decrypt test after rotation, and controlled retirement of old keys. Do not send keys through chat or commit them.
5. **Hardware and host resilience:** host reboot/power-loss test, disk pressure/failure, network interruption, certificate expiry, storage outage, and recovery timing on actual buyer hardware.
6. **Antivirus:** customer-approved full scanning engine/policy if full AV is a contractual requirement; the current PE/ELF signature gate is not full AV.
7. **Hosted Neon:** bind the populated acceptance branch to an exact current commit and matching Vercel preview deployment, then execute HTTP acceptance. For PITR, the production snapshot capacity must be resolved by the Neon project owner without deleting the existing restore point, then a new timestamped snapshot and isolated restore must be executed for the present primary state. Historical superseded proof is not sufficient.
8. **Team 1 dependency:** resolve the HTTP acceptance cleanup failure `TENANT_CONTEXT_SIGNING_KEY_REQUIRED` and rerun the exact-head HTTP suite before item 226 is closed.

## 5. Three-platform connectivity and current state

- **GitHub:** repository read/write access was available. PR #722 merged; current main CI, self-hosted acceptance, CodeQL, push gate and Vercel workflow passed on the merge SHA.
- **Neon:** connected read-only inspection found the `opscore-production` primary branch ready and the separate `opscore-acceptance` project ready. Its default branch's `opscore_acceptance` database is empty, but the `acceptance-clean-security-2026-11-22` branch is populated and passed the metadata/RLS probes listed under item 205. No Vercel deployment was found for that branch, so this is not a complete preview HTTP acceptance. Production data was not mutated.
- **Vercel:** project `opscore-platform` is connected. Its latest observed READY production deployment metadata pointed to commit `9bdaf1e2f95bd9d65cd767372fe5df505d249b9b`, not this audit SHA. The exact-main Vercel workflow completed successfully, but the project response reported `live: false` and no custom domains. No production deployment or environment variable was changed. No production deployment or environment variable was changed.

## 6. Ledger integrity warning

The central 242-item ledger on main still declares its `main` field as `593e6a175d7eaa8b3a5097099e1d771c85049231` and reports 77 CLOSED / 26 PARTIAL / 64 OPEN / 75 BLOCKED, although current main is `3e28b75f09de3d709388e65ed8124b303cc60008`. Its rows for 50–100 are stale (they still carry an old generic “no Docker in auditor environment” reason despite merged PRs and newer successful Docker workflows). This report intentionally leaves the central ledger untouched per the Team 2 instruction; its owner should rebind it separately using the evidence above.

## 7. Final decision

**Engineering implementation is substantially closed in-repo. Commercial/customer acceptance is not fully closed.** Do not mark the entire Team 2 scope CLOSED until the external requirements in section 4 are evidenced. No stale branch was merged, no production data or secrets were changed, and no buyer/hardware/offsite/PITR result is fabricated.
