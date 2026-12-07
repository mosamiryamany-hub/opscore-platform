# OpsCore 242 reconciliation (evidence class only)

- main: `59b8533014d062c5398ec8fcce97cfe0abc09580`
- ledger pointer field: `59cb1a1d744078aaabec52e0f4191089b094c990`
- generated: `2026-12-07T14:41:40.440351+00:00`
- **status promotions: none**

## Status counts

| Status | Count |
|--------|-------|
| BLOCKED | 75 |
| CLOSED | 77 |
| OPEN | 64 |
| PARTIAL | 26 |

## Evidence class counts

| Class | Count |
|-------|-------|
| MISSING | 40 |
| PRESENT_UNCLASSIFIED | 123 |
| STALE_OR_HISTORICAL | 79 |

## Rules
- CLOSED is **not** granted here.
- STALE_OR_HISTORICAL evidence must be re-proven on current main before any promotion.
- BLOCKED/OPEN remain until environment-specific evidence exists.
