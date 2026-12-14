# Branch 246 — team-1/blocked-backup-recovery-closure

- Batch: 013 · Main baseline: `7124c7992e77a95e8ee3d20df51f1be61e7bd766`
- Head: `08cc0d1d16d4438bacd83674d599526846069c75` · Ahead/behind: **7 / 123** · compare reports 109 changed paths / 7,002 line changes.
- PR: none found for this head · branch-specific Actions runs: none returned.
- **Classification corrected after direct current-main tree/blob comparison: MAIN_STRONGER / INTEGRATED WITH EVIDENCE GAPS.**

## Integration proof

A recursive Git tree comparison was performed between the exact branch head and current `main`:
- All **124** branch-relevant paths (acceptance report, backup script, test, and the entire `docs/closure/team-1/blocked-50-81/` subtree) exist on current main.
- **120/124 blobs are byte-identical** between the branch and current main.
- The four non-identical tree entries reduce to two actual file differences plus their containing directory tree objects:
  1. `TEAM1_BLOCKED_BACKUP_RECOVERY_ACCEPTANCE.md`: main adds an explicit SUPERSEDED banner, points to the live closure ledger/release report, and warns that its root status snapshot and counts are historical.
  2. `backend/scripts/backup-postgres-encrypted.js`: main replaces direct output-directory mkdir/chmod with `ensureBackupDir(outputDir)` and exports additional helpers (`run`, `assertNonEmptyRegularFile`). This is stronger hardening than the branch version.
- Therefore the evidence/harness package is already present on main; no branch-only product or evidence file was identified in this path set. Branch 246 has no extraction value as a whole. Main is the authoritative and more advanced implementation.

## Deep evidence review — caveats that remain even though files are integrated

1. **Stale evidence baseline.** `EVIDENCE_INDEX.json` declares `mainSha=fdb8ff95adac5268d5c5dedc1091943f1edffd6e`, not the harvest baseline `7124c799...`. The evidence index is a historical snapshot; it must not be represented as newly revalidated against current main.
2. **Eight binary artifacts named by SHA256SUMS are absent from the Git tree on both branch and main.** The missing paths are:
   - `raw/faults/item79-decrypt.dump`
   - `raw/faults/item65.dump`
   - `raw/restore-drill/restored.pgdump`
   - `raw/restore-drill-after-fix/restored.pgdump`
   - `raw/keys/rotated-archive.aesgcm`
   - `raw/filesystem/item66-decrypt.dump`
   - `raw/paired/extracted.dump`
   - `raw/paired/snapshot.bundle.aesgcm`
   
   All eight SHA256SUMS entries are therefore external/local-artifact claims; their payload bytes cannot be recomputed from the repository tree.
3. **Item 69 WORM evidence is internally inconsistent.** `raw/offsite/item69.json` says the WORM bucket already existed (`created=false)); it reports File Lock enabled and a Compliance retention record. But the attempted delete is rejected with `Unauthorized/access_denied` and an application-key capability message, while the same record labels this `rejectionIsRetentionNotPermission=true`. That label is not supported by the recorded error. The overwrite attempt is `ALLOWED`, producing a new version with `RetentionMode.NONE`; the original retained version remains. The evidence does not prove the delete rejection was caused by retention rather than insufficient key permissions, or that overwrite prevention is enforced at object-name level.
4. **Item 68 round-trip is self-consistent but externally evidenced.** The JSON records matching local/remote/downloaded byte counts and SHA-256/SHA-1 for the B2 round-trip. The source encrypted file is not in the Git tree; independent verification requires access to the external object and provider-side audit.
5. **Item 71 remains externally blocked.** The narrative says cron and notifications were delivered, but the structured evidence index marks item 71 `EXTERNAL-BLOCKED` pending independent live alert-channel confirmation. The narrative cannot override this.
6. **Item 75 remains a human blocker.** `KEY_CUSTODY_AND_ESCROW_PLAN.md` leaves the alternate custodian blank and requires written delegation plus a witnessed recovery exercise.
7. **Harness scope limits.** Item 64 is process-kill during restore, not a full host/power interruption. Item 55's key-rotation evidence is a sample and structural format-migration evidence is limited.

## Evidence and extraction disposition

- The evidence package is integrated into main, but its old evidence index and missing external payloads remain limitations. Do not call all listed raw evidence independently verified.
- Treat item 69 as evidence of version-level Compliance retention with a same-key delete control; do not overstate it as immutable object-name behavior or default retention for subsequent versions.
- Do not treat item 71 as closed without independent scheduler/alert receipts.
- Do not close item 75 without named alternate custodian, signed delegation and witnessed recovery test.
- Do not port the branch backup script: current main's `ensureBackupDir` hardening is stronger.
- Do not modify the closure ledger in this harvest.

## Decision

**MAIN_STRONGER / INTEGRATED WITH EVIDENCE GAPS.** Keep branch 246 only as historical provenance until the global dependency sweep is complete. It is not an extraction candidate and is not deletion-approved in this pass.
