# Ledger rebind reconciliation — 2026-12-07

| Field | Value |
|-------|-------|
| New main pointer | `b784aae58edae381dfb7914362eda223a57ae091` |
| Previous pointer | `69460fbaf182d23d884f6af5a1e67e0de9c826c9` |
| Items | 242 |
| Counts | {'CLOSED': 77, 'PARTIAL': 26, 'OPEN': 64, 'BLOCKED': 75} |
| Status promotions | **none** |
| Migration preflight | contiguous=true; duplicateNumbers=[]; collisions 031 & 081 (suffix-distinguished) |

## Rule
Historical CLOSED evidence is retained but **not** asserted as production proof on `b784aae58edae381dfb7914362eda223a57ae091` without per-item revalidation.
