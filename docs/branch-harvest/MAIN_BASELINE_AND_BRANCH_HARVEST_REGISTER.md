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
