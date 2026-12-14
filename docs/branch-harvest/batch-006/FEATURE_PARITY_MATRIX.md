# Batch 006 — Feature Parity Matrix

Main SHA: `7124c7992e77a95e8ee3d20df51f1be61e7bd766`

| Feature ID | Source branch # | Title | Classification |
|---|---:|---|---|
| B6-F101-HOLD | 101 | Commercial HOLD decision + runtime role audit | BRANCH_UNIQUE_NOT_ON_MAIN |
| B6-F101-RESIDUALS | 101 | Buyer residuals doc variant | PARTIALLY_ON_MAIN |
| B6-F102-TRUST | 102 | v0.11.62.18 bilingual customer trust pack | BRANCH_UNIQUE_NOT_ON_MAIN |
| B6-F102-RELEASE | 102 | Exact-commit release isolation tooling | PARTIALLY_ON_MAIN |
| B6-F103-CLOSEOUT | 103 | Full-site closeout live evidence 2026-11-23 | MAIN_STRONGER |
| B6-F104-LEDGER | 104 | Ledger rebind after #871 | MAIN_STRONGER |
| B6-F105-LEDGER | 105 | Ledger rebind main~1543 | MAIN_STRONGER |
| B6-F106-RECON | 106 | Post-898 reconciliation audit docs | PARTIALLY_ON_MAIN |
| B6-F107-NEON | 107 | Team2 Neon preview evidence refresh v2 | PARTIALLY_ON_MAIN |
| B6-F108-WS00 | 108 | WS-00 Section1 closeout docs | PARTIALLY_ON_MAIN |
| B6-F109-PG18 | 109 | PG18 ledger reconcile evidence | MAIN_STRONGER |
| B6-F110-GATES | 110 | PG18 closure gates tooling | FULLY_ON_MAIN |
| B6-F111-SLA | 111 | Contact Center first-response SLA | MAIN_STRONGER |
| B6-F112-FRESH | 112 | Digital Twin snapshot freshness | FULLY_ON_MAIN |
| B6-F113-OWNER | 113 | Owner approval login gate | MAIN_STRONGER |
| B6-F114-READY | 114 | Provider readiness contracts | FULLY_ON_MAIN |
| B6-F115-PORTFOLIO | 115 | Financial portfolio report | MAIN_STRONGER |
| B6-F116-SUPPLY | 116 | Global supply / warehouse / marketplace | PARTIALLY_ON_MAIN |
| B6-F116-091 | 116 | Migration 091 reservations/serials | MAIN_STRONGER |
| B6-F117-MCP | 117 | MCP CC readonly tools (rebased) | FULLY_ON_MAIN |
| B6-F118-MCP | 118 | MCP CC readonly tools (original) | MAIN_STRONGER / DUPLICATE of 117 |
| B6-F119-ROOMS | 119 | Enterprise command/simulation/workflow rooms | FULLY_ON_MAIN |
| B6-F119-PORTFOLIO | 119 | Portfolio within enterprise-complete | MAIN_STRONGER |
| B6-F120-DEADLOCK | 120 | Postgres large-data deadlock gate | FULLY_ON_MAIN |

## Counts (pre-dedup feature rows = 24)

| Classification | Count |
|---|---:|
| FULLY_ON_MAIN | 6 |
| MAIN_STRONGER | 10 |
| PARTIALLY_ON_MAIN | 6 |
| BRANCH_UNIQUE_NOT_ON_MAIN | 2 |
| DUPLICATE (explicit) | 1 (118→117) |
