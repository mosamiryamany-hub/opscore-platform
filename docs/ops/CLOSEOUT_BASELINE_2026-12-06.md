# OpsCore Closeout Baseline — Phase 0 / Census

**Generated:** 2026-12-06T13:53:55.895798Z  
**Official main SHA:** `1402514a93041f15b1b84167ae8bd84ba61afaf8`  
**Message:** docs(ops): branch cleanup statement — 206 heads measured (#751)

## Principles applied
- No branch deleted before value proven on main or explicitly DROP-documented.
- No production direct mutation.
- Decisions auditable; AI opinion alone is not evidence.
- External buyer items remain BLOCKED, not fake-CLOSED.

## Inventory snapshot
| Metric | Value |
|--------|-------|
| Open PRs after cleanup | 5 |
| Remote branches (API pages) | 191 |
| Tags (commercial series present) | v0.11.62.x series |
| CI on tip (OpsCore CI / CodeQL / B2 paired) | success on prior tip; re-verify after this docs PR |

## Open PRs — decision cards

### #750 — feat(security): port section-2 evidence gates from security/section-2-evidence-20261206
- Branch: `integration/section2-evidence-port-20261206`
- Draft: False
- Decision: **HOLD** pending green required checks + rebase onto current main
- Action: do not merge while behind/blocked/dirty

### #734 — fix(security): make signed RLS context transaction-only
- Branch: `security/team1-transaction-only`
- Draft: False
- Decision: **HOLD** pending green required checks + rebase onto current main
- Action: do not merge while behind/blocked/dirty

### #733 — docs(ops): refresh Team 2 exact-main Neon preview evidence
- Branch: `docs/team2-neon-preview-evidence-refresh-20261206-v2`
- Draft: False
- Decision: **HOLD** pending green required checks + rebase onto current main
- Action: do not merge while behind/blocked/dirty

### #716 — test: bound PostgreSQL acceptance server startup
- Branch: `fix/acceptance-http-startup-bounded-2026-12-06`
- Draft: False
- Decision: **HOLD** pending green required checks + rebase onto current main
- Action: do not merge while behind/blocked/dirty

### #708 — docs(closure): rebind unified 242-item ledger to current main after PR 707
- Branch: `docs/unified-242-rebind-0257d685-20261205`
- Draft: False
- Decision: **HOLD** pending green required checks + rebase onto current main
- Action: do not merge while behind/blocked/dirty


## Closed this wave
- #751 MERGED baseline docs cleanup
- #688 CLOSED superseded
- #712 CLOSED superseded
- #694 CLOSED superseded
- #742 CLOSED superseded
- #717 CLOSED dirty superseded

## Remaining closeout work (honest)
1. Rebase and prove CI for #750, #734, #716, #733, #708 or CLOSE with DROP reason.
2. Branch retirement only after per-branch MERGE/DROP decision (191 heads cannot be mass-deleted).
3. 242 ledger: CLOSED only with independent evidence; EXTERNAL stays EXTERNAL.
4. B2 Execute residual and buyer/device items remain operationally BLOCKED where previously measured.

## Gate
Phase 0 baseline is **set**. Merge pipeline for remaining PRs continues only with green required checks on current main tip.
