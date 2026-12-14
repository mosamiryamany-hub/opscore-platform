# Batch 008 — Dependencies and risks

| Risk | Branches | Detail |
|---|---|---|
| Stale ledger promotion | 150,153–157,159,160 | Would regress main ledger |
| Stale CI/workflow snapshots | 144,151 | Branch workflows much smaller than main |
| Unvalidated larger release workflow | 149 | Needs functional diff before any future absorption |
| Overlapping probe scripts | 145,148 | Do not double-count |

No DEVICE_REQUIRED items introduced by this batch analysis.
