# Main Baseline and Branch Harvest Register

## Baseline

- **Main SHA at Batch 006:** `7124c7992e77a95e8ee3d20df51f1be61e7bd766`
- **Harvest branch:** `harvest` (created from main for documentation only)

## Batches

| Batch | Range | Status | Main SHA | Report root |
|------:|-------|--------|----------|-------------|
| 006 | 101–120 | BATCH_6_COMPLETE | `7124c7992e77a95e8ee3d20df51f1be61e7bd766` | docs/branch-harvest/batch-006/ |

## Batch 006 summary

- 20/20 branches examined; all SHAs matched assignment
- Unique off-main product runtime features proven: **0**
- Unique off-main documentation artifacts: **2** (HOLD decision/audit; trust pack .18)
- Deduplicated feature rows recorded: see FEATURE_PARITY_MATRIX.md


## Note on harvest ref naming

GitHub already had `refs/heads/harvest/inventory-20261214`, so a flat branch named `harvest` cannot be created (directory/file ref conflict). Batch 006 documentation was pushed to **`harvest/batch-006-docs`** at SHA `c26ab499bbc64d997af6cdfe2ecf08f966a732e1`.


---

## Harvest ref namespace resolution (2026-12-14, Batch 008 assignment)

| Step | Result | SHA |
|---|---|---|
| Live `harvest/inventory-20261214` | archived | `7b51c8dcdd4e7dedb4d2afc38374cd167fec3876` |
| Archive branch | `archive/harvest-inventory-20261214` | same SHA verified |
| Nested `harvest/batch-006-docs` | archived then deleted | `37dc0b17a465e923ecf482ddb1db09a03471ecf1` → `archive/harvest-batch-006-docs` |
| Nested `harvest/batch-007-docs` | archived then deleted | `2444d4cab265093bddb82ebba93b454f5fb3de1e` → `archive/harvest-batch-007-docs` |
| Flat `harvest` created | at Batch 005 commit | `83bbf5900276f4982ca4524237f722534b03f216` |
| Deleted | `harvest/inventory-20261214` only after archive verify | 204 |

Batch 005 documentation remains reachable at the harvest base commit above. Batch 006/007 content remains on archive branches listed.

## Batch 008 (branches 141–160)

- Status: **BATCH_8_COMPLETE**
- Main SHA: `7124c7992e77a95e8ee3d20df51f1be61e7bd766`
- Reports: `docs/branch-harvest/batch-008/`
- Unique runtime features off main: **0**
- FULLY_ON_MAIN: 2 · MAIN_STRONGER: 14 · PARTIALLY_ON_MAIN: 2 · DUPLICATE: 1 · NEEDS_RUNTIME_VALIDATION: 1


## Batch 007 (branches 121–140)

- Status: **BATCH_7_COMPLETE** (20/20 branches, per published Batch 007 executive report).
- Reports: `docs/branch-harvest/batch-007/`.
- The directory is present on `harvest`; the historical source archive remains preserved at `archive/harvest-batch-007-docs` (SHA `2444d4cab265093bddb82ebba93b454f5fb3de1e`). No archive replacement or rewrite was performed.

## Batch 009 (branches 161–180)

- Status: **BATCH_9_PARTIAL**.
- Main baseline: `7124c7992e77a95e8ee3d20df51f1be61e7bd766` (same at final recheck).
- Reports: `docs/branch-harvest/batch-009/`.
- 20/20 inventory rows identified; 20/20 live full SHAs resolved and matched the inventory prefixes; 20/20 compare results reference the same main head.
- 19 distinct branch tip SHAs; branches 178 and 180 are the same full SHA.
- Confirmed feature themes: Alertmanager verifier hardening (branch 163, runtime validation required); Neon preview workflow input (168, partial/dependency review); license regression test (169, test-only and CI failure); PITR sequential clone handling (178/180 duplicate; main stronger). No `BRANCH_COMPLETE_MAIN_INCOMPLETE` feature proven.
- Cross-branch patch-id/unique-commit deduplication and local test execution remain outstanding; see Batch 009 executive report.
