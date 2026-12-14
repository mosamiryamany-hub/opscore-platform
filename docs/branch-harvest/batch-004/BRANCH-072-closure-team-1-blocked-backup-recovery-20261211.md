# Branch 072 — closure/team-1-blocked-backup-recovery-20261211

## Snapshot
- Repository: `mosamiryamany-hub/opscore-platform`
- Verified branch head: `08cc0d1d16d4438bacd83674d599526846069c75`
- Main baseline: `7124c7992e77a95e8ee3d20df51f1be61e7bd766`
- Merge base: `a9824016ca0dba913f85521b5ee2e0565b9c5154`
- Branch ahead / behind main: 7 / 123
- Commits ahead: 7; Complete commit graph inventory is recorded below, including merge-parent ancestry, and reconciles with the compare ahead count.
- Changed paths: 109; added 108, modified 1, removed 0.
- PR / CI: #919 closed unmerged; 7/7 PR-event runs success (48939384965, 48939384929, 48939384949, 48939384936, 48939385110, 48939385024, 48939384977).

## Complete changed-path inventory returned by compare
- `TEAM1_BLOCKED_BACKUP_RECOVERY_ACCEPTANCE.md` — added; +572/-0
- `backend/scripts/backup-postgres-encrypted.js` — modified; +42/-2
- `backend/test/backup-workdir-sweep.test.js` — added; +64/-0
- `docs/closure/team-1/blocked-50-81/EVIDENCE_INDEX.json` — added; +645/-0
- `docs/closure/team-1/blocked-50-81/KEY_CUSTODY_AND_ESCROW_PLAN.md` — added; +36/-0
- `docs/closure/team-1/blocked-50-81/harness/00-env.sh` — added; +16/-0
- `docs/closure/team-1/blocked-50-81/harness/20-backup-restore.sh` — added; +44/-0
- `docs/closure/team-1/blocked-50-81/harness/30-negative.js` — added; +110/-0
- `docs/closure/team-1/blocked-50-81/harness/40-filesystem.sh` — added; +60/-0
- `docs/closure/team-1/blocked-50-81/harness/50-faults.sh` — added; +107/-0
- `docs/closure/team-1/blocked-50-81/harness/55-cutpoint.sh` — added; +44/-0
- `docs/closure/team-1/blocked-50-81/harness/60-workdir-custody.sh` — added; +28/-0
- `docs/closure/team-1/blocked-50-81/harness/70-paired-bundle.sh` — added; +105/-0
- `docs/closure/team-1/blocked-50-81/harness/80-pitr.sh` — added; +64/-0
- `docs/closure/team-1/blocked-50-81/harness/90-keys-retention.sh` — added; +66/-0
- `docs/closure/team-1/blocked-50-81/harness/95-offsite-b2.py` — added; +221/-0
- `docs/closure/team-1/blocked-50-81/harness/decrypt.js` — added; +24/-0
- `docs/closure/team-1/blocked-50-81/harness/fingerprint.sql` — added; +20/-0
- `docs/closure/team-1/blocked-50-81/harness/raw/restore-drill/backup.json` — added; +12/-0
- `docs/closure/team-1/blocked-50-81/harness/raw/restore-drill/backup.stderr` — added; +0/-0
- `docs/closure/team-1/blocked-50-81/harness/raw/restore-drill/rpo-newest-committed-tx.txt` — added; +1/-0
- `docs/closure/team-1/blocked-50-81/harness/raw/restore-drill/source-fingerprint.txt` — added; +8/-0
- `docs/closure/team-1/blocked-50-81/raw/SHA256SUMS.txt` — added; +8/-0
- `docs/closure/team-1/blocked-50-81/raw/app/business-scenario.txt` — added; +12/-0
- `docs/closure/team-1/blocked-50-81/raw/app/health-after-writes.json` — added; +1/-0
- `docs/closure/team-1/blocked-50-81/raw/app/health.json` — added; +1/-0
- `docs/closure/team-1/blocked-50-81/raw/app/server.log` — added; +1/-0
- `docs/closure/team-1/blocked-50-81/raw/environment.txt` — added; +19/-0
- `docs/closure/team-1/blocked-50-81/raw/faults/item64-retry.txt` — added; +0/-0
- `docs/closure/team-1/blocked-50-81/raw/faults/item64.txt` — added; +11/-0
- `docs/closure/team-1/blocked-50-81/raw/faults/item65-backup.json` — added; +12/-0
- `docs/closure/team-1/blocked-50-81/raw/faults/item65-decrypt.json` — added; +1/-0
- `docs/closure/team-1/blocked-50-81/raw/faults/item65.stderr` — added; +0/-0
- `docs/closure/team-1/blocked-50-81/raw/faults/item65.txt` — added; +19/-0
- `docs/closure/team-1/blocked-50-81/raw/faults/item79-cert.json` — added; +1/-0
- `docs/closure/team-1/blocked-50-81/raw/faults/item79-decrypt.json` — added; +1/-0
- `docs/closure/team-1/blocked-50-81/raw/faults/item79-disk.json` — added; +1/-0
- `docs/closure/team-1/blocked-50-81/raw/faults/item79-net.json` — added; +1/-0
- `docs/closure/team-1/blocked-50-81/raw/faults/item79-tlsmode.json` — added; +1/-0
- `docs/closure/team-1/blocked-50-81/raw/faults/item79.txt` — added; +26/-0
- `docs/closure/team-1/blocked-50-81/raw/filesystem/item54-backup.json` — added; +12/-0
- `docs/closure/team-1/blocked-50-81/raw/filesystem/item54-backup.stderr` — added; +0/-0
- `docs/closure/team-1/blocked-50-81/raw/filesystem/item54-decrypt.json` — added; +1/-0
- `docs/closure/team-1/blocked-50-81/raw/filesystem/item54.dump` — added; +0/-0
- `docs/closure/team-1/blocked-50-81/raw/filesystem/item54.txt` — added; +3/-0
- `docs/closure/team-1/blocked-50-81/raw/filesystem/item57-backup.json` — added; +12/-0
- `docs/closure/team-1/blocked-50-81/raw/filesystem/item57-fail.json` — added; +0/-0
- `docs/closure/team-1/blocked-50-81/raw/filesystem/item57-fail.stderr` — added; +1/-0
- `docs/closure/team-1/blocked-50-81/raw/filesystem/item57-fix.txt` — added; +11/-0
- `docs/closure/team-1/blocked-50-81/raw/filesystem/item57.txt` — added; +14/-0
- `docs/closure/team-1/blocked-50-81/raw/filesystem/item58.txt` — added; +7/-0
- `docs/closure/team-1/blocked-50-81/raw/filesystem/item66-decrypt.json` — added; +1/-0
- `docs/closure/team-1/blocked-50-81/raw/filesystem/item66-fail.json` — added; +12/-0
- `docs/closure/team-1/blocked-50-81/raw/filesystem/item66.txt` — added; +7/-0
- `docs/closure/team-1/blocked-50-81/raw/keys/backup-k2.json` — added; +12/-0
- `docs/closure/team-1/blocked-50-81/raw/keys/item68-probe.json` — added; +1/-0
- `docs/closure/team-1/blocked-50-81/raw/keys/item68.txt` — added; +5/-0
- `docs/closure/team-1/blocked-50-81/raw/keys/item70-run.json` — added; +12/-0
- `docs/closure/team-1/blocked-50-81/raw/keys/item70.txt` — added; +7/-0
- `docs/closure/team-1/blocked-50-81/raw/keys/item74.txt` — added; +7/-0
- `docs/closure/team-1/blocked-50-81/raw/keys/item76.txt` — added; +7/-0
- `docs/closure/team-1/blocked-50-81/raw/negative-battery.json` — added; +113/-0
- `docs/closure/team-1/blocked-50-81/raw/negative-battery.stderr` — added; +0/-0
- `docs/closure/team-1/blocked-50-81/raw/offsite/item68.json` — added; +28/-0
- `docs/closure/team-1/blocked-50-81/raw/offsite/item68.txt` — added; +16/-0
- `docs/closure/team-1/blocked-50-81/raw/offsite/item69.json` — added; +107/-0
- `docs/closure/team-1/blocked-50-81/raw/offsite/item69.txt` — added; +19/-0
- `docs/closure/team-1/blocked-50-81/raw/offsite/owner-initial-probe.json` — added; +10/-0
- `docs/closure/team-1/blocked-50-81/raw/offsite/owner-initial-probe.md` — added; +16/-0
- `docs/closure/team-1/blocked-50-81/raw/paired/db-manifest.txt` — added; +1920/-0
- `docs/closure/team-1/blocked-50-81/raw/paired/fs-manifest.txt` — added; +1920/-0
- `docs/closure/team-1/blocked-50-81/raw/paired/item59.txt` — added; +19/-0
- `docs/closure/team-1/blocked-50-81/raw/paired/item60.txt` — added; +2/-0
- `docs/closure/team-1/blocked-50-81/raw/paired/layout-dst.json` — added; +1/-0
- `docs/closure/team-1/blocked-50-81/raw/paired/layout-src.json` — added; +1/-0
- `docs/closure/team-1/blocked-50-81/raw/paired/materialised-files.txt` — added; +1/-0
- `docs/closure/team-1/blocked-50-81/raw/paired/pack.json` — added; +1/-0
- `docs/closure/team-1/blocked-50-81/raw/paired/pg_restore.stderr` — added; +0/-0
- `docs/closure/team-1/blocked-50-81/raw/paired/rto-bundle.json` — added; +8/-0
- `docs/closure/team-1/blocked-50-81/raw/paired/rto-unpack.json` — added; +1/-0
- `docs/closure/team-1/blocked-50-81/raw/paired/unpack.json` — added; +1/-0
- `docs/closure/team-1/blocked-50-81/raw/paired/verify-baseline.json` — added; +1/-0
- `docs/closure/team-1/blocked-50-81/raw/pitr/basebackup.log` — added; +4/-0
- `docs/closure/team-1/blocked-50-81/raw/pitr/item72.txt` — added; +15/-0
- `docs/closure/team-1/blocked-50-81/raw/pitr/pitr-start.log` — added; +2/-0
- `docs/closure/team-1/blocked-50-81/raw/pitr/recovered-markers.txt` — added; +1/-0
- `docs/closure/team-1/blocked-50-81/raw/recon/pr497-backup-postgres-encrypted.js` — added; +170/-0
- `docs/closure/team-1/blocked-50-81/raw/restore-drill-after-fix/artifact-sha256.txt` — added; +2/-0
- `docs/closure/team-1/blocked-50-81/raw/restore-drill-after-fix/backup.json` — added; +12/-0
- `docs/closure/team-1/blocked-50-81/raw/restore-drill-after-fix/backup.stderr` — added; +0/-0
- `docs/closure/team-1/blocked-50-81/raw/restore-drill-after-fix/decrypt.json` — added; +1/-0
- `docs/closure/team-1/blocked-50-81/raw/restore-drill-after-fix/decrypt.stderr` — added; +0/-0
- `docs/closure/team-1/blocked-50-81/raw/restore-drill-after-fix/fingerprint.diff` — added; +0/-0
- `docs/closure/team-1/blocked-50-81/raw/restore-drill-after-fix/pg_restore.stderr` — added; +0/-0
- `docs/closure/team-1/blocked-50-81/raw/restore-drill-after-fix/restored-fingerprint.txt` — added; +8/-0
- `docs/closure/team-1/blocked-50-81/raw/restore-drill-after-fix/rpo-newest-committed-tx.txt` — added; +1/-0
- `docs/closure/team-1/blocked-50-81/raw/restore-drill-after-fix/source-fingerprint.txt` — added; +8/-0
- `docs/closure/team-1/blocked-50-81/raw/restore-drill-after-fix/timings.json` — added; +11/-0
- `docs/closure/team-1/blocked-50-81/raw/restore-drill/artifact-sha256.txt` — added; +2/-0
- `docs/closure/team-1/blocked-50-81/raw/restore-drill/backup.json` — added; +12/-0
- `docs/closure/team-1/blocked-50-81/raw/restore-drill/backup.stderr` — added; +0/-0
- `docs/closure/team-1/blocked-50-81/raw/restore-drill/decrypt.json` — added; +1/-0
- `docs/closure/team-1/blocked-50-81/raw/restore-drill/decrypt.stderr` — added; +0/-0
- `docs/closure/team-1/blocked-50-81/raw/restore-drill/fingerprint.diff` — added; +0/-0
- `docs/closure/team-1/blocked-50-81/raw/restore-drill/pg_restore.stderr` — added; +0/-0
- `docs/closure/team-1/blocked-50-81/raw/restore-drill/restored-fingerprint.txt` — added; +8/-0
- `docs/closure/team-1/blocked-50-81/raw/restore-drill/rpo-newest-committed-tx.txt` — added; +1/-0
- `docs/closure/team-1/blocked-50-81/raw/restore-drill/source-fingerprint.txt` — added; +8/-0
- `docs/closure/team-1/blocked-50-81/raw/restore-drill/timings.json` — added; +11/-0

## Content-level findings
109 changed paths: one Team 1 acceptance report, one modified encrypted-backup implementation, one backup workdir-sweep test, and 106 evidence/harness/raw-result paths under docs/closure/team-1/blocked-50-81. Direct checks: the workdir-sweep test and EVIDENCE_INDEX.json are byte-identical on main. The index records 27 PASS / 0 FAIL / 2 EXTERNAL-BLOCKED (items 71 and 75); item 64 demonstrates process-kill, not host power loss. The backup implementation differs from main (branch blob 032134a02ac11550a3f5b162eb79248325f2927e; main blob ab6fb7aeb747a163a088f04e7ea1a58b28b3af5f); current main is canonical and appears newer. PR #919 closed unmerged and was superseded by later accepted evidence. Preserve provenance; no wholesale transplant.

## Preliminary disposition
`MAIN_STRONGER (backup code) / HOLD_FOR_EVIDENCE (evidence package)`

## Remaining verification
- Commit graph enumeration is complete; continue the remaining content, artifact and dependency checks.
- Validate every raw evidence file against manifests/checksums and exact workflow runs; confirm artifact retention and external dependencies.
- Complete remaining branch/main blob comparisons and test/SQL/RLS/workflow permission review.
- Re-read live refs before final sign-off.

Scope: inventory only; no main, closure ledger, PR, branch ref, deployment or artifact modified.

Status: `FIRST_PASS_RECORDED — SECOND_PASS_PENDING`.


## Commit SHA inventory — first-parent chain
Merge-base found. First-parent commits returned: 2; compare ahead count: 7. Oldest to newest:
- `03c10f329cbee3aabe1a8339e7509f49eeb53a9a` — merge(main): sync closure/team-1-blocked-backup-recovery-20261211 with main a982401 preserving 109 branch paths [merge commit]
- `08cc0d1d16d4438bacd83674d599526846069c75` — docs(team-1): align backup acceptance with EVIDENCE_INDEX honesty

First-parent list differs from compare ahead count because a merge commit brings side-parent ancestry. The compare ahead count remains authoritative for total unique commits; secondary-parent SHAs are not yet fully enumerated.


## Complete unique commit inventory — merge-aware
Compare reports 7 commits ahead of main. The first-parent route from head to merge-base exposed the merge commit and final follow-up (2 commits), while the merge's side parent is a separate 5-commit branch history. The union of the two paths is the complete 7-commit unique set, oldest to newest:
1. `cffe48d6e4d895ed3e72b452bf07ed93048a30d9` — real restore evidence and workspace orphan sweep
2. `c40005ca2229cf1860388bb62d06357ce8ecbacb` — B2 off-site and WORM evidence
3. `9279bc0d9f7441c6a27b5deeebe69607000a445e` — key custody and escrow plan
4. `56c02bdb2f424d54cf028bba194377f7383a0adc` — cron schedule and delivered alerts
5. `e17a4210f9f4e97727b192af03f71072e5f3b175` — caveat correction
6. `03c10f329cbee3aabe1a8339e7509f49eeb53a9a` — merge main into evidence branch (merge commit; parents a9824016ca0dba913f85521b5ee2e0565b9c5154 and e17a4210f9f4e97727b192af03f71072e5f3b175)
7. `08cc0d1d16d4438bacd83674d599526846069c75` — final alignment with evidence index
The five side-parent commits were separately compared against main; their merge-base is `fdb8ff95adac5268d5c5dedc1091943f1edffd6e`, and all five were enumerated. The two first-parent commits complete the seven unique commits ahead.


## Second-pass evidence/provenance findings
The committed EVIDENCE_INDEX.json states `27 PASS / 0 FAIL / 2 EXTERNAL-BLOCKED (71,75)`, and explicitly says item 64 is process-kill only, not host power-loss evidence. Its generated timestamp is 2026-12-11T19:14Z and its mainSha is `fdb8ff95adac5268d5c5dedc1091943f1edffd6e`. The branch merge history also contains an earlier acceptance report commit whose summary says `28 PASS / 0 FAIL / 1 EXTERNAL-BLOCKED` and says item 71 passed; the later index says 71 remains external-blocked. This is a material evidence/status inconsistency. Treat the later index as the current branch's explicit summary for audit purposes, but do not promote either count into the authoritative ledger; reconcile raw cron/alert evidence and the 71 assertion before any closure decision.
The branch includes a merge commit `03c10f329cbee3aabe1a8339e7509f49eeb53a9a` with parents `a9824016ca0dba913f85521b5ee2e0565b9c5154` and `e17a4210f9f4e97727b192af03f71072e5f3b175`. The five unique commits on the side-parent line are separately listed in the merge-aware commit inventory above. The index's evidence mainSha is older than current main; the artifacts must remain tied to that historical run/source snapshot.
No submitted PR reviews or inline review threads were found for PR #919. Its 7 PR-event runs were green, but that is not independent review or proof of all 109 files being present on main.


## Exact source diff: encrypted backup implementation
A line-level comparison of `backend/scripts/backup-postgres-encrypted.js` found only three changed lines between this branch and main (same 308 lines):
- Branch creates/chmods the output directory directly with `mkdir(..., {recursive:true, mode:0700})` and `chmod(...,0700)`.
- Main routes this through `ensureBackupDir(outputDir)`, which is the stricter custody contract that rejects an unsafe directory type/owner/symlink before backup material is created.
- Branch module exports `ensureBackupDir` and `sweepStaleWorkDirs` but does not export `run` or `assertNonEmptyRegularFile`; main exports the latter functions as well.
This confirms main's backup script is the stronger canonical implementation; do not transplant the branch script. This is a source-level comparison, not a full test execution of the two versions.


## Full commit graph inventory (including merge parents)
Complete reachable commits unique to this branch relative to merge-base (7 total), oldest to newest:
1. `cffe48d6e4d895ed3e72b452bf07ed93048a30d9`
2. `c40005ca2229cf1860388bb62d06357ce8ecbacb`
3. `9279bc0d9f7441c6a27b5deeebe69607000a445e`
4. `56c02bdb2f424d54cf028bba194377f7383a0adc`
5. `e17a4210f9f4e97727b192af03f71072e5f3b175`
6. `03c10f329cbee3aabe1a8339e7509f49eeb53a9a` — merge commit, parents: `a9824016ca0dba913f85521b5ee2e0565b9c5154` and `e17a4210f9f4e97727b192af03f71072e5f3b175`.
7. `08cc0d1d16d4438bacd83674d599526846069c75`
The merge-base is `a9824016ca0dba913f85521b5ee2e0565b9c5154`. The 5 side-parent commits were independently enumerated from e17a4210 to base fdb8ff95; however the second-parent chain is an ancestor of main and not counted in ahead. The 7 unique commits listed reconcile with compare ahead=7.


## Second-pass merge-aware commit inventory and evidence caveat — 2026-12-14
Live branch head re-read: `08cc0d1d16d4438bacd83674d599526846069c75`; main remains `7124c7992e77a95e8ee3d20df51f1be61e7bd766`. The compare ahead count is seven. Merge-aware union now enumerates all seven unique commits: `cffe48d6e4d895ed3e72b452bf07ed93048a30d9`, `c40005ca2229cf1860388bb62d06357ce8ecbacb`, `9279bc0d9f7441c6a27b5deeebe69607000a445e`, `56c02bdb2f424d54cf028bba194377f7383a0adc`, `e17a4210f9f4e97727b192af03f71072e5f3b175`, merge `03c10f329cbee3aabe1a8339e7509f49eeb53a9a`, and head `08cc0d1d16d4438bacd83674d599526846069c75`. The side-parent five commits plus two first-parent commits reconcile to seven. Existing evidence caveat remains: index records 27 PASS / 0 FAIL / 2 EXTERNAL-BLOCKED (71,75), while an earlier report claimed 28 PASS / 1 EXTERNAL-BLOCKED; item 64 is process-kill, not host power loss. Raw artifact checksums, expiry, provenance, external dependencies and item 71 discrepancy remain unresolved. Main's backup implementation is stronger and canonical; no transplant.


## Second-pass conflict and code-delta review

PR #919 is closed unmerged and explicitly superseded by clean port #924. Its four review comments identify a material contradiction that prevents treating the evidence report as acceptance:
- `TEAM1_BLOCKED_BACKUP_RECOVERY_ACCEPTANCE.md` claims 28 PASS / 1 EXTERNAL-BLOCKED and marks item 71 PASS.
- `EVIDENCE_INDEX.json` claims 27 PASS / 0 FAIL / 2 EXTERNAL-BLOCKED (items 71 and 75), and its `mainSha` is `fdb8ff95adac5268d5c5dedc1091943f1edffd6e`.
- PR #919's review notes explicitly require reconciling the index/report from raw artifacts, regenerating hashes and binding evidence to the exact current main. They also explicitly reject treating process SIGKILL as host-loss evidence for item 64, and restrict item 55 to old-key readability within the current envelope, not pre-V1 format compatibility.
- Item 75 remains blocked pending a named alternate key custodian and authorization. Item 71's alert channel is not independently confirmed live in the evidence index.
- The PR review says all 7 workflows succeeded, but self-hosted fresh DB, Neon Preview and Production Neon PITR were skipped. Green CI does not resolve these evidence conflicts.

**Conclusion:** this branch's 106 evidence/harness/raw-result files are valuable audit material but are not a clean, current-main acceptance packet. Preserve as historical evidence; do not promote the aggregate PASS count or claim items 64/71/75 closed from this branch.

### Exact backup script delta against current main

Branch blob: `032134a02ac11550a3f5b162eb79248325f2927e`; main blob: `ab6fb7aeb747a163a088f04e7ea1a58b28b3af5f`; both are 308 lines. The direct content comparison found the functional differences:
- At main's output-directory setup, main calls `ensureBackupDir(outputDir)`; branch bypasses it with direct `mkdir({recursive:true,mode:0700})` and `chmod(0700)`. The helper rejects symlinks, non-directories, owner mismatch and verifies final 0700 permissions. The branch therefore regresses path/ownership validation even though the helper remains defined.
- Main exports `run` and `assertNonEmptyRegularFile` in addition to the branch exports; branch omits these exports. Main's `main()` also begins with elapsed-time tracking and uses the stronger directory gate before creating backup material.
- Main still includes `sweepStaleWorkDirs`; the branch's helper export does not compensate for bypassing the output-directory gate.

**Feature classification:** backup code delta is `MAIN_STRONGER`; do not transplant branch code. The branch-only evidence package is `HOLD_FOR_EVIDENCE` because of stale binding and the report/index contradiction. This is not an implementation to extract.

### Exact-head PR and artifact status

PR #919 was closed unmerged; 7/7 PR-event workflows were successful, but artifact listing for runs 48939384965 and 48939384929 returned no artifacts. The review notes record the other external acceptance jobs as skipped. No current production/Neon acceptance or host power-loss proof is established by this PR.

Status remains `HOLD_FOR_EVIDENCE — HISTORICAL PACKAGE WITH MATERIAL REPORT/INDEX CONFLICT; MAIN BACKUP IMPLEMENTATION STRONGER`.


## Second-pass artifact download, integrity verification and preservation — 2026-12-14

Downloaded and preserved 14 GitHub Actions artifacts associated with this branch's PR runs 48939384949, 48939385110, 48939385024 and 48939384977. The DR operational acceptance archive is artifact 16601722226 (3,955 bytes; GitHub digest sha256:6b3ac6024dbb9c3fad3c02161b45ab5aa2af0a92d146e9a59f9991b19156ec50). Its contents record a real Docker daemon/Compose named-volume test, PostgreSQL dump plus attachment bundle, clean restore with DB and attachment SHA-256 equality, wrong-key/checksum failure preserving the active pointer, and systemd scheduler/watchdog acceptance. The archive ZIP integrity test passes and recomputed SHA-256 matches GitHub artifact metadata. The Cosign archive 16602031088 is also preserved; result.json says PASS / NON_PRODUCTION_PR_ONLY, signature verification PASS_CI_VERIFIED, sourceCommit 9c78fc04ef39e2c113a9ca9bc98efdd46bd2d1d0, and productionReleasePerformed=false. This is PR-only signed-source evidence, not production release approval.

A total preservation bundle contains all 25 downloaded artifact ZIPs for branches 072 and 079, with a machine-readable SHA-256 manifest. All 25 ZIP archives pass CRC/integrity testing, and all 25 recomputed SHA-256 values match the corresponding GitHub artifact digest metadata. Bundle SHA-256: 26a9614f4ce94a6e25e0992495342ce92bbcb38d534dae3642194c31061a7eba. Preserved in the user's Library at /OpsCore/Branch-Harvest/Batch-004/Artifacts-2026-12-14/Batch004_artifact_preservation_bundle_verified.zip; manifest at the same folder as Batch004_artifact_manifest_verified.json. The original artifacts remain in GitHub until their listed expiries; this Library copy protects against expiration. Evidence does not resolve the historical item-71 PASS vs EXTERNAL-BLOCKED discrepancy, external off-site dependencies, or prove host power-loss acceptance. Branch status remains HOLD_FOR_EVIDENCE; no ledger or main changes.


## Direct blob comparison against current main — evidence package presence

All 109 paths in the merge-base comparison were checked against the current-main recursive tree by path and blob SHA. Exactly **107/109** paths are already present and byte-identical on main, including the EVIDENCE_INDEX, workdir-sweep test, raw logs, harnesses, checksum manifest and supporting evidence files. The only two differing blobs are the root acceptance report (main's version is explicitly marked `SUPERSEDED (2026-12-14)`) and `backend/scripts/backup-postgres-encrypted.js` (main is stronger, see above). Thus the raw evidence package is not branch-only; it is already retained on main. Its provenance conflict/stale SHA remains a reason not to use it as current acceptance evidence, not a reason to preserve this branch for unique content.


## Item 71/75 status reconciliation — 2026-12-14

A direct re-read of the exact branch files confirms an internal contradiction for item 71:

- `EVIDENCE_INDEX.json` declares `27 PASS / 0 FAIL / 2 EXTERNAL-BLOCKED (71, 75)`.
- The acceptance report's executive summary says item 71 was closed by a scheduled cron run and two owner-channel alerts, but its detailed item table still labels item 71 `EXTERNAL-BLOCKED` pending an independently live operational alert channel.
- The evidence-index entries tagged with item 71 do not include a dedicated item-71 raw evidence record; the index's explicit item-71/75 linkage only shows the key custody plan for item 75.
- The included `95-offsite-b2.py` harness is explicitly scoped to B2 round-trip and WORM evidence for items 68–70; it does not establish item 71 scheduler/alert delivery.

Accordingly, item 71 is **not reconciled by the branch evidence package** and must remain treated as externally blocked for this harvest assessment. This is a documentation/evidence consistency finding only; no ledger state is changed. Item 75 remains externally blocked because the alternate key custodian and written delegation are blank in `KEY_CUSTODY_AND_ESCROW_PLAN.md`. The 27 PASS count is an aggregate claim in the index and is not sufficient to override these item-specific discrepancies.
