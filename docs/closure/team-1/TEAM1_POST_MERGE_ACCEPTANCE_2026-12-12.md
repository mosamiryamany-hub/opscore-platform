# Team 1 — current-main evidence reconciliation (2026-12-12)

## Exact repository head
- Repository: `mosamiryamany-hub/opscore-platform`
- Current main at review: `2daca252b12a385fde6fd689394d8949a185cba9`
- PR #955 code merge: `045fafc1fa64ea6b6414758b686ff50597f588f4`
- PR #958 WAL/PITR workflow merge: `2daca252b12a385fde6fd689394d8949a185cba9`
- PR #924 raw backup/recovery evidence package merge: `0a96bc6e649b092d01c9b1dbb6759503b7b6eee5` (ancestor of current main; compare reports current main ahead 23, behind 0)
- This is a Team-1-only evidence reconciliation, not a full 242-item revalidation.

## New current-main proof: items 72 and 73
- Workflow run: `48982950461`; job: `150659812913`; result SUCCESS on exact main `2daca252b12a385fde6fd689394d8949a185cba9`.
- Artifact: `16620002531`, SHA-256 `c448c818b1c5ddf349bf9217961351994a171c81b6365737a6297c6d41979c95`.
- PostgreSQL primary and restore: 18.7.
- Physical base backup PASS; WAL archive PASS; archived segment `000000010000000000000005`, 16,777,216 bytes.
- Timestamp-targeted recovery PASS: pre-target marker recovered (1); post-target marker excluded (0); recovery promoted.
- Disposable drill metrics: simulated RPO gap 361 ms; restore RTO 1,271 ms.
- The artifact explicitly says `productionRpoRto=NOT_CERTIFIED`. Therefore this closes the repository's self-hosted WAL/PITR acceptance items 72/73, not Production Neon PITR or production RPO/RTO item 78.

## Rebound archive proof: items 53 and 54
- Main push workflow run `48981181863`, job `150654173215`, SUCCESS on code-bearing main `045fafc1fa64ea6b6414758b686ff50597f588f4`, an ancestor of current main.
- Item 53: injected pg_dump exit 0 with invalid archive bytes; real PostgreSQL 18 pg_restore rejected them; no final or temporary artifact published (`ITEM53_PASS`).
- Item 54: genuine zero-table PostgreSQL database; 893-byte custom archive; pg_restore --list and restore succeeded; restored user-table count zero (`ITEM54_PASS`).

## Concurrent-write consistency: item 65
- Lab report records its source main baseline as `fdb8ff95adac5268d5c5dedc1091943f1edffd6e`; the raw evidence package was committed later by PR #924 at `0a96bc6e649b092d01c9b1dbb6759503b7b6eee5`, an ancestor of current main. The lab run was local (no GitHub Actions run ID), not executed on the current main commit.
- Unchanged current-main harness blobs: `50-faults.sh` = `2c0b847c8213201e6e9d18efe031ab10ad271ec3`; `55-cutpoint.sh` = `dd3eba70b7e622d820b3dd560a2a2f044a7a36df`.
- Raw `item65.txt` SHA-256: `dda2f26dfbd519267f78c2d26d1d7efb0759a8249ff1e63d093591b80dec39e0`.
- During pg_dump, 300 paired work_order/audit_log transactions committed. Source work_orders rose 1,280,000 -> 1,280,300; restored snapshot contained 1,280,001 (one committed concurrent pair); orphan pairs in either direction = 0; attachment/work-order joins = 1,920; deterministic fingerprints matched across tenants, app_users, work_orders, attachments and audit_log.
- The later current-main backup script change adds output-directory owner/mode preflight and module exports; the pg_dump snapshot invocation and encryption/verification path remain unchanged. Item 65 is therefore CLOSED within the tested concurrent-write snapshot-consistency scope; no production RPO/SLO claim is made.

## Current B2 provider failure — items 68/69
- Latest paired-B2 workflow_dispatch run `48971596528` on main `3961a98e248b28e7a7f07f9722a683e37bff2d4f` failed before upload at `rclone backend versioning`: HTTP 403 `InvalidAccessKeyId` (job `150623487724`). No current paired bundle was written and no Object Lock acceptance occurred on the designated bucket.
- A separate credential-acceptance workflow run `48971595064` stopped at the intentional `reject-unconfirmed` gate because the exact confirmation input was absent; it did not test the credentials.
- The scheduled production backup run `48980226748` also failed at the S3 upload endpoint with a closed connection. Do not treat historical B2 roundtrip/WORM tests as current paired-bundle proof.
- Required recovery: rotate the Backblaze application key; update GitHub Actions secrets `OPSC_BACKUP_B2_APPLICATION_KEY_ID` and `OPSC_BACKUP_B2_APPLICATION_KEY`; never paste secret values into chat; then rerun the protected credential and paired-bundle workflows.

## Partial evidence strengthened
- Item 70: raw retention harness removed only expired snapshots, retained recent snapshots and untouched non-snapshot files; run `48980524340`/job `150652061497` passed systemd timer, retention checkpoint and watchdog acceptance. Customer-host timer activation and B2 lifecycle remain.
- Item 71: scheduler/watchdog/alert hook passed CI; independent confirmation of a durable customer-owned alert receiver remains absent. Keep PARTIAL.
- Item 78: lab full restore RTO 26.326 seconds for 623 MB; snapshot cut-point RPO 0; daily schedule permits up to 24 hours plus run duration. Current-main disposable WAL/PITR drill is separately measured above. Owner-approved targets and production-scale measurements remain absent.
- Item 79: disk-full ENOSPC, network refusal, wrong CA/hostname and TLS downgrade failed closed; last-good backup remained with unchanged SHA-256 and decrypted successfully. Raw run recorded one temporary workspace remaining; rerun current-main fault harness before closure.
- Items 41, 55, 64, 68, 69 and 80 retain PARTIAL for their existing documented gaps.
- Items 50 and 75 remain BLOCKED: unresolved Genspark source SHA/PR and human-appointed alternate key custodian/dual-control exercise.

## Team 1 status after this reconciliation
- CLOSED: 53, 54, 65, 72, 73.
- PARTIAL: 41, 55, 64, 68, 69, 70, 71, 78, 79, 80.
- BLOCKED: 50, 75.
- This scope contains 17 ledger IDs, although the earlier task description called it 16. Counts above are from the explicit ID list.
