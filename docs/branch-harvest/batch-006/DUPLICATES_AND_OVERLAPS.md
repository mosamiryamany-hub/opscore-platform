# Batch 006 — Duplicates and overlaps

## MCP Contact Center (117 vs 118)

| Branch | Role | vs main |
|---|---|---|
| 117 `feat/mcp-contact-center-readonly-rebased-20261213` | Rebased line | **FULLY_ON_MAIN** for mcp-server.js / test / docs |
| 118 `feat/mcp-contact-center-readonly-tools-20261213` | Pre-rebase | mcp-server.js **older/shorter** than main; **DUPLICATE / SUPERSEDED** by 117+main |

## Financial portfolio (115 vs 119)

Both touch `financial-portfolio-report.js` + tests. Main is ahead of both. Treat as one feature family; no double-count as unique.

## Ledger rebind family (104, 105, 109)

Three snapshots of `UNIFIED_CLOSURE_LEDGER_242.*` — all **MAIN_STRONGER**. Overlapping purpose; none should replace main ledger.

## Closeout / trust / residuals docs (101–103, 106, 108)

Overlapping commercial closeout narrative across dates; main `REMAINING_CLOSEOUT_GATES.md` is the largest current ops gates doc observed.
