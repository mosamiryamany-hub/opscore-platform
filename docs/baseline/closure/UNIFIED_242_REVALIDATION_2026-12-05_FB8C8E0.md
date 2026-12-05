# OpsCore — Unified 242-item revalidation

**Repository:** `mosamiryamany-hub/opscore-platform`  
**Exact audited base:** `main fb8c8e0342042fd4522cf9e0d1b1757d4517e702`  
**Audit branch:** `audit/unified-242-revalidation-fb8c8e0-2026-12-05`  
**Date:** 2026-12-05  
**Scope:** all 242 ledger items across 14 sections.

## Result

| Status | Count |
|---|---:|
| CLOSED | 51 |
| PARTIAL | 38 |
| OPEN | 134 |
| BLOCKED | 19 |
| **Total** | **242** |

**191 items are not yet CLOSED.** This is an evidence-based reconciliation candidate, not a commercial-release certification.

## Current main and merged work

- Main tip verified as `fb8c8e0342042fd4522cf9e0d1b1757d4517e702`, created by merge of PR #693 at 2026-12-05 13:13:56 UTC.
- PR #693 is merged; its paired backup/restore and off-host S3 implementation is now in main.
- PR #688 and PR #694 remain open Drafts. Neither was merged. PR #694's Combined GIS/Contact Center PostgreSQL 18 acceptance failed at the signed RLS purpose/raw-GUC proof step; the rest of the job after that step was skipped.
- PR #667 is merged. GIS web/backend/security engineering and Android engineering/CI are attested closed; Android Play release, iOS native/device, commercial map licensing, offline basemaps and routing/geocoding provider acceptance remain separate open tracks.

## Section 3 — database and migrations

Items 36–49 are recorded CLOSED (14/14) using `docs/baseline/closure/SECTION_3_STATUS_2026-12-05.md`, production migration parity run 47515395252, and isolated PostgreSQL 18/PostGIS acceptance run 47515395283. The PR #693 merge changed backup/self-hosted files but did not change `backend/sql/postgres` or the migration runner. The current follow-up PostgreSQL 18 job was still running during this audit; this does not assert that every workflow on the latest main passed.

## Section 4 — backup, restore and DR

PR #693 merged as `fb8c8e0`. Exact-tree PR checks:

- [Paired off-host S3 + PostgreSQL 18 recovery — run 47523533380](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/47523533380): PASS. Steps include adapter/bundle policy tests and real S3 API upload/readback plus PostgreSQL 18 paired-bundle recovery.
- [Real local Docker runtime — run 47523533464](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/47523533464): PASS. It exercises fresh install, `install.sh` to health, encrypted paired DB+attachment backup/restore, app-container recreation persistence, and injected interrupted-restore rollback recovery.
- [Installer safety — run 47523533404](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/47523533404): PASS.

Remaining partial/blocked areas include the full disk/network/certificate/storage/WAL failure matrix, measured production RPO/RTO, custody/escrow ownership, and WAL/PITR (items 72–73). Item 50 remains blocked because the supplied abbreviated reference `d71b1235` cannot be resolved to a commit/PR.

## Section 5 — self-hosted runtime

Current-main post-merge Self-hosted Docker acceptance run 47523879582 has now completed SUCCESS on fb8c8e0, confirming the real local runtime acceptance after merge.

The exact-tree Docker acceptance proves items 82, 83 and 85; installer safety plus the real install run supports item 96; the actual TLS-verified PostgreSQL connection in the app runtime supports item 88; independent self-hosted execution supports item 94. Partial evidence is recorded for network isolation, health/restart behavior, pooling/RLS context, hosted-vs-self-hosted separation and image pinning. Host reboot, DB-container recreation, broad fault matrix, resource/log limits, image upgrade/rollback, external-outage resilience and portability matrix remain unproven.

## Sections 1–2 and current gates

- Section 1 is 7 CLOSED / 5 PARTIAL. Old branch/tag and workflow inventories and SBOM verification need refresh. The current Vercel run failed SBOM verification.
- Section 2 statuses are not promoted from the unmerged PRs. The latest candidate PR #694 has a failed signed-RLS-purpose acceptance; items remain as last verified on main.
- Current-main OpsCore CI run 47523879623 failed at the Compose A1 resolved secret boundary before the fresh stack could start.
- Current-main Vercel run 47523879637 failed at CycloneDX SBOM verification.
- Current-main local runtime run 47523879582 completed SUCCESS; installer guard run 47523879529 passed.

## Governance and next action

This ledger and report are committed only to `audit/unified-242-revalidation-fb8c8e0-2026-12-05`. No direct write to `main`, no PR merge, and no production mutation were performed. Review the candidate, resolve the current-main A1 and SBOM failures, re-run exact-head gates, and then promote only item statuses with their own evidence. The canonical main ledger remains stale until an authorized merge.
