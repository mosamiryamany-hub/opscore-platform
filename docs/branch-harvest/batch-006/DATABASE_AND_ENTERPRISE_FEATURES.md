# Batch 006 — Database and enterprise features

| Item | Branch | vs main |
|---|---|---|
| Migration 085 FK covering indexes | 110 | FULLY_ON_MAIN |
| Migration numbering / privilege / no-hidden-failure gates | 110 | FULLY_ON_MAIN |
| schema-constraint-review.js | 110 | DIFFERS; main longer |
| Supply SQL 090 marketplace | 116 | FULLY_ON_MAIN |
| Supply SQL 091 reservations/serials | 116 | MAIN_STRONGER |
| Supply SQL 092 FORCE RLS | 116 | FULLY_ON_MAIN |
| Large-data deadlock test (item 47) | 120 | FULLY_ON_MAIN |
| PG18 ledger reconcile snapshots | 109 | MAIN_STRONGER (ledger file) |
| Enterprise rooms + blueprint | 119 | FULLY_ON_MAIN |
| MCP server enterprise integration | 117 | FULLY_ON_MAIN |

No BRANCH_UNIQUE database migration was found that is absent from main in this batch (090–092 and 085 already present).
