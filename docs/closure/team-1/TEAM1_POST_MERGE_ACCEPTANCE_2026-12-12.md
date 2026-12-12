# Team 1 — current-main evidence reconciliation (2026-12-12)

## Exact repository head
- Repository: `mosamiryamany-hub/opscore-platform`
- Current main targeted by this reconciliation: `137d59829fa96cdaa5e144c422e8ef3f80232141` (the WAL/PITR evidence described below was run on its ancestor `2daca252b12a385fde6fd689394d8949a185cba9`).
- PR #955 code merge: `045fafc1fa64ea6b6414758b686ff50597f588f4`
- PR #958 WAL/PITR workflow merge: `2daca252b12a385fde6fd689394d8949a185cba9`
- PR #924 raw backup/recovery evidence package merge: `0a96bc6e649b092d01c9b1dbb6759503b7b6eee5` (ancestor of current main; compare reports current main ahead 23, behind 0)
- This is a Team-1-only evidence reconciliation, not a full 242-item revalidation.

## Historical WAL/PITR proof: items 72 and 73 (PARTIAL pending current-head rerun)
- Workflow run: `48982950461`; job: `150659812913`; result SUCCESS on ancestor main `2daca252b12a385fde6fd689394d8949a185cba9`; the reconciliation target is now `137d59829fa96cdaa5e144c422e8ef3f80232141`.
- Artifact: `16620002531`, SHA-256 `c448c818b1c5ddf349bf9217961351994a171c81b6365737a6297c6d41979c95`.
- PostgreSQL primary and restore: 18.7.
- Physical base backup PASS; WAL archive PASS; archived segment `000000010000000000000005`, 16,777,216 bytes.
- Timestamp-targeted recovery PASS: pre-target marker recovered (1); post-target marker excluded (0); recovery promoted.
- Disposable drill metrics: simulated RPO gap 361 ms; restore RTO 1,271 ms.
- The artifact explicitly says `productionRpoRto=NOT_CERTIFIED`. Therefore items 72/73 remain PARTIAL until the acceptance is rerun and bound to the exact resulting current main SHA; this does not establish Production Neon PITR or production RPO/RTO item 78.

## Historical archive proof: items 53 and 54 (PARTIAL pending current-head rerun)
- Main push workflow run `48981181863`, job `150654173215`, SUCCESS on ancestor main `045fafc1fa64ea6b6414758b686ff50597f588f4`; these items remain PARTIAL until rerun on the exact resulting current main SHA.
- Item 53: injected pg_dump exit 0 with invalid archive bytes; real PostgreSQL 18 pg_restore rejected them; no final or temporary artifact published (`ITEM53_PASS`).
- Item 54: genuine zero-table PostgreSQL database; 893-byte custom archive; pg_restore --list and restore succeeded; restored user-table count zero (`ITEM54_PASS`).

## Concurrent-write consistency: item 65
- PR-head workflow run: `48984781561`; job: `150665635527`; commit `a412b917c317ba0c070a5e3a7089d713c13c70a6`; result SUCCESS.
- Artifact: `16620903159`, SHA-256 `dd7b92ca1619e99d300ae5cbf24dc9aab536d3ccff78f77da732c07d43808f8f`; result file SHA-256 `1a87c1d048ba4831b141d0f5fd53da7cf7a6fe431e0d522eea2c03ff7f2ae041`.
- Disposable PostgreSQL 18.7 test seeded 100,000 work_order/audit_log pairs; 300 paired writes committed after pg_dump acquired its snapshot. Restored snapshot contained exactly 100,000 work orders and 100,000 audit rows; 0 concurrent rows leaked; 0 orphan work-order/audit rows. Dump size 59,341,141 bytes; restore duration 5,479 ms.
- This acceptance is on the PR head, not main. Item 65 remains PARTIAL until the same workflow passes on post-merge main and the run is bound to the resulting main SHA.
- The earlier local 1.28M-row lab report from PR #924 remains supplementary historical evidence only.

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
- CLOSED: none promoted in this reconciliation.
- PARTIAL: 41, 53, 54, 55, 64, 65, 68, 69, 70, 71, 72, 73, 78, 79, 80.
- BLOCKED: 50, 75.
- This scope contains 17 ledger IDs. Item 65 is held PARTIAL pending post-merge main acceptance. Ledger totals: 195 CLOSED / 25 PARTIAL / 0 OPEN / 22 BLOCKED.
