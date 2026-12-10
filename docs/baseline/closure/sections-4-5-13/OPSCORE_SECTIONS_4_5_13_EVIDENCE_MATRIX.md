# SECTIONS 4 / 5 / 13 - EVIDENCE MATRIX

Evidence measured against main SHA: 8f3da4e9e07437199fa33ab35e1a03e4c579dd75
Repository HEAD at reconciliation: 5781fd7f51d2285fe4aeb60b4b5ae7e4d26be073 (metadata pointer only; evidence was not rerun on this head)
Measured (UTC): 2026-12-10T08:03:54Z
Environment class: ISOLATED (GitHub-hosted ubuntu-24.04, real Docker + systemd). No Production evidence.
Ledger: CLOSED 77 / PARTIAL 29 / OPEN 64 / BLOCKED 72 / TOTAL 242.
Section 4: 3 PARTIAL (61,62,63) + 29 BLOCKED. Section 5: 19 BLOCKED. Section 13: 13 CLOSED (HISTORICAL) + 2 BLOCKED.
Labels: PASS / FAIL / BLOCKED / NOT EXECUTED / SKIPPED / HISTORICAL EVIDENCE

| Section | Items | CLOSED | PARTIAL | OPEN | BLOCKED |
|---|---|---|---|---|---|
| 4 - Backup / B2 / DR | 32 | 0 | 3 | 0 | 29 |
| 5 - Self-hosted | 19 | 0 | 0 | 0 | 19 |
| 13 - Neon / PITR | 15 | 13 | 0 | 0 | 2 |
| Total | 66 | 13 | 3 | 0 | 50 |

Repository-wide status counts, recomputed from ledger item rows: 242 = 77 CLOSED / 29 PARTIAL / 64 OPEN / 72 BLOCKED.

| Item | Old | New | Evidence | Label |
|---|---|---|---|---|
| 61 Atomic restore protocol | BLOCKED | PARTIAL | run 48105912307 | PASS (isolated scope) |
| 62 Attachment swap failure rollback | BLOCKED | PARTIAL | run 48105912307 | PASS (isolated scope) |
| 63 DB swap failure ordering | BLOCKED | PARTIAL | run 48105912307 | PASS (isolated scope) |

promotedItemCount = 0. The 3 PARTIAL statuses (items 61-63) retain isolated-run evidence from run 48105912307; this is not a revalidation against the current repository HEAD. Current-head item-by-item revalidation count = 0.

Items 207-219: CLOSED-IN-REPO, evidence is HISTORICAL EVIDENCE, not revalidated at evidence-measurement main 8f3da4e or current repository HEAD 5781fd7.

Remaining 50 blocked: 29 section-4 (B2 cycle or RPO/RTO), 19 section-5 (real host, runners 0), 2 section-13 (Neon credential; PITR also needs tenantAccessorUsesVerifier).

Deliverable hashes: SHA256SUMS.md in this directory.
