# Branch 246 — team-1/blocked-backup-recovery-closure

- Batch: 013 · Main baseline: `7124c7992e77a95e8ee3d20df51f1be61e7bd766`
- Head: `08cc0d1d16d4438bacd83674d599526846069c75` · Commit: 2026-12-12T06:01:48Z
- Ahead / Behind: **7 / 123** · Compare: 109 files, 7,002 line changes
- PR: none found for this head · branch-specific Actions runs: none returned
- Classification: **UNIQUE_PARTIAL / HOLD_FOR_EVIDENCE**

## Changed paths and capability
Large backup/recovery evidence package, including `TEAM1_BLOCKED_BACKUP_RECOVERY_ACCEPTANCE.md`, `backend/scripts/backup-postgres-encrypted.js`, 50–81 evidence index, and a dedicated harness for backup/restore, negative cases, filesystem custody, fault injection, paired DB+attachment bundles, PITR, key retention and off-site B2.

The report describes a 623 MB PostgreSQL 18.7 restore, 1.28M work orders, 1.92K attachments, 1.376M audit rows, TLS verify-full, fingerprint matching, PITR and B2 retention. These are claims recorded in branch documentation; no branch Actions run or independently fetched raw runtime artifact was verified in this pass.

## Evidence quality / contradictions
- Evidence index records **27 PASS / 0 FAIL / 2 EXTERNAL-BLOCKED (71,75)**.
- The narrative says item 71's scheduled run and two owner notifications were delivered, but the item table still marks 71 EXTERNAL-BLOCKED. This must be reconciled against raw artifacts and owner-channel receipts.
- Item 75 remains blocked pending a named alternate key custodian and authorization.
- Evidence index `mainSha` is `fdb8ff95adac5268d5c5dedc1091943f1edffd6e`, not this batch's main baseline. Rebind/revalidation is required; do not infer evidence is current.
- Current main's backup implementation is close but not byte-identical; the branch's evidence/harness is the material candidate, not an automatic code replacement.

## Decision
Retain as a **high-value evidence candidate**. Revalidate all raw evidence against current main and resolve item 71 contradiction and item 75 owner dependency. No closure-ledger status changes. Dependency audit and evidence authenticity review remain open; **not deletion-eligible**.
