# Branch 246 — team-1/blocked-backup-recovery-closure

- Batch: 013 · Main baseline: `7124c7992e77a95e8ee3d20df51f1be61e7bd766`
- Head: `08cc0d1d16d4438bacd83674d599526846069c75` · Ahead/behind: **7 / 123** · compare reports 109 changed paths / 7,002 line changes.
- PR: none found for this head · branch-specific Actions runs: none returned.
- Classification: **UNIQUE_PARTIAL / HOLD_FOR_EVIDENCE / MATERIAL RAW-ARTIFACT GAP**.

## Capability and code delta

The branch adds a large backup/recovery evidence package: encrypted PostgreSQL backup implementation delta (42 additions / 2 deletions), 50–81 acceptance narrative, evidence index, custody plan, restore/fault/PITR/offsite harnesses, and raw text/JSON records. The branch report claims a 623 MB PostgreSQL 18.7 restore with 1.28M work orders, 1.92K attachments and 1.376M audit rows.

The current-main backup script was fetched directly and is a close descendant, with a different blob SHA. The branch code is not approved for wholesale replacement; the branch-only value is primarily its evidence/harness package and any precisely isolated hardening that survives line-by-line review.

## Deep evidence review — new findings

1. **Evidence index is bound to a stale main head.** `EVIDENCE_INDEX.json` declares `mainSha=fdb8ff95adac5268d5c5dedc1091943f1edffd6e`, not the harvest baseline `7124c799...`. No automatic transfer of closure confidence is valid; each claim must be re-run or independently rebound to the current baseline.
2. **The eight-entry SHA256 manifest has 8/8 missing payload paths in the branch tree.** The manifest names:
   - `raw/faults/item79-decrypt.dump`
   - `raw/faults/item65.dump`
   - `raw/restore-drill/restored.pgdump`
   - `raw/restore-drill-after-fix/restored.pgdump`
   - `raw/keys/rotated-archive.aesgcm`
   - `raw/filesystem/item66-decrypt.dump`
   - `raw/paired/extracted.dump`
   - `raw/paired/snapshot.bundle.aesgcm`
   
   None of those eight paths exists in the branch's recursive Git tree. The checksums are claims about external/local artifacts, not verifiable from the committed branch. The tracked raw tree contains 97 entries, but this does not supply the missing binary payloads.
3. **Item 69 WORM evidence is internally inconsistent.** `raw/offsite/item69.json` says the WORM bucket already existed (`created=false)); it reports File Lock enabled and a Compliance retention record. But the attempted delete is rejected with `Unauthorized/access_denied` and an application-key capability message, while the same record labels this `rejectionIsRetentionNotPermission=true`. That label is not supported by the recorded error. The overwrite attempt is recorded as `ALLOWED`, producing a new version with `RetentionMode.NONE`; the original retained version remains. Therefore the artifact does not independently prove that the delete rejection was caused by retention rather than insufficient key permissions, nor that overwrite prevention is enforced at the object-name level.
4. **Item 68 round-trip is internally consistent but still externally evidenced.** The JSON records local/remote/downloaded byte counts and matching SHA-256/SHA-1 for the B2 round-trip. The raw JSON is committed, but the local encrypted source file itself is not in the Git tree; independent verification requires the external object/file and provider-side audit access.
5. **Item 71 remains unresolved.** The acceptance narrative says cron scheduling and notifications were delivered, but the evidence index honesty note still marks item 71 `EXTERNAL-BLOCKED` pending independent live alert-channel confirmation. The narrative is not enough to override the structured blocker.
6. **Item 75 remains a human blocker.** `KEY_CUSTODY_AND_ESCROW_PLAN.md` explicitly leaves the alternate custodian blank and says written delegation plus a witnessed recovery exercise are required.
7. **Harness scope has limits.** Item 64 is described by the evidence index as process-kill during restore, not a full host/power interruption. Item 55's key-rotation evidence is only a sample and structural format-migration evidence is limited.

## Evidence disposition

- Evidence index claims 27 PASS / 0 FAIL / 2 EXTERNAL-BLOCKED, but the deep review adds a material verification caveat: the eight binary payloads listed in SHA256SUMS are absent from the branch tree, and item 69's error classification is contradicted by its own API error payload.
- Do not count the manifest hashes as verified payload hashes until the original bytes are provided and recomputed.
- Do not count item 69 as proof of retention-enforced delete denial until the test is repeated with a key whose delete capability is sufficient and the API returns a retention-specific denial.
- Do not treat the narrative statement for item 71 as closure evidence without independent schedule/alert receipts.
- Do not close item 75 without named alternate custodian, signed delegation and a witnessed recovery test.

## Decision

Retain branch 246 as a **high-value partial evidence/harness candidate**, but downgrade its raw-evidence confidence to **UNVERIFIED / EXTERNAL PAYLOADS MISSING**. The missing binary payloads, stale evidence main SHA, item 69 mismatch, item 71 external confirmation, and item 75 custody decision are mandatory reconciliation items. No ledger state change is made or implied.

Deletion/dependency gate remains open. No main/PR/production/ledger changes were made by this harvest.
