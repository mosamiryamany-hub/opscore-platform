<!-- Batch 007 — documentation only. Generated from git objects; no product change. -->
# Batch 007 — Duplicates, overlaps and intra-branch clustering

## 1. Group 133 / 134 / 135 — ledger pointer

| Pair | Diff |
|---|---|
| 133 vs 134 | 20 files, +1230 / -295 |
| 133 vs 135 | 20 files, +1228 / -295 |
| **134 vs 135** | **2 files, +14 / -16** |

Ledger counts measured at each head:

| Head | CLOSED | PARTIAL | OPEN | BLOCKED | items |
|---|---|---|---|---|---|
| 133 `ead8f05f` | 77 | 29 | 64 | 72 | 242 |
| 134 `8c825d72` | 95 | 11 | 64 | 72 | 242 |
| 135 `fe0b2f2e` | 95 | 11 | 64 | 72 | 242 |
| main `7124c799` | **234** | **0** | **0** | **8** | 242 |

**Verdict.** 134 and 135 are the same work (2-file delta, identical counts) — one is a re-do of the other after the 133 stage. 133 is an earlier, weaker stage (CLOSED 77). All three are ledger-only and all three are **behind main by 139–157 CLOSED items**. None is a candidate.

## 2. Group 137 / 138 / 139 / 140 — production, release, restore, testing evidence

| Pair | Diff |
|---|---|
| 137 vs 138 | 6 files, +25 / -127 |
| 137 vs 139 | 2 files, +23 / -14 |
| 137 vs 140 | 9 files, +36 / -372 |
| 138 vs 139 | 6 files, +138 / -27 |
| 138 vs 140 | 5 files, +17 / -251 |
| 139 vs 140 | 9 files, +38 / -383 |

All four are authored by `Spark` on 2026-12-11 and all four touch the same two ledger files. They are **parallel slices of one closure pass**, not independent features: 137 also adds a real migration, 138/139/140 are ledger-only.

**Verdict.** 138, 139 and 140 are patch-equivalent to main (`git cherry` `-`). 137's migration is on main. The group is fully absorbed by main. It should be treated as **one** historical closure pass, counted once.

## 3. Group 121 / 129 / 124 — restore, evidence, buyer delivery

* 121 shares `backend/scripts/backup-postgres-encrypted.js` with 124 (124 re-adds the file as `A` while main has its own evolved copy) — a destructive overlap if both were ever merged.
* 129 touches `backend/src/store.js`, which is also touched by 122's chain indirectly (`server.js`). No textual conflict, but both sit in the request path.
* No branch in this batch is an ancestor of another: every merge-base is below main's head.

## 4. Cross-batch overlap

Prior documentation branches exist and were read for naming only:

| Ref | Contents |
|---|---|
| `harvest/batch-006-docs` @ `37dc0b17a` | register + 20 branch reports for 101–120 |
| `harvest/inventory-20261214` @ `7b51c8dcd` | inventory-only branch |
| `docs/branch-harvest-main-baseline-20261214` @ `285e411b0` | 113 KB register + batch-001..005 reports |

`main` itself contains **no** `docs/branch-harvest/` tree, so the flat `harvest` branch mandated by the brief could not exist and could not be "used as is". See `BRANCH_INVENTORY.md` §2.

**Deferred:** exact Feature-ID reuse across batches 001–006 is not asserted here. Batch 007 uses the `F7-###` namespace; the cross-batch ID merge belongs to the consolidation pass over the unified register, which needs the 113 KB register diffed against the `F7` rows.

## 5. Duplication totals

| Kind | Count |
|---|---|
| Branches collapsed into one feature (134/135) | 2 → 1 |
| Branches collapsed as one closure pass (137/138/139/140) | 4 → 1 concept, 4 distinct files-worth |
| Ledger-only branches in this batch | 7 (133,134,135,136*,138,139,140) |
| Features surviving deduplication | **24** |

\* 136 also adds real product code (`webhook-verify.js`), which is already on main.
