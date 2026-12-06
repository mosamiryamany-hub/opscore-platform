# Closeout Decision Records — 2026-12-06

Baseline main at analysis start: `12400502fc63` (may advance after merges).

## Decision process
Branch → Analyze → Decision → Validate → Merge/Archive → Verify → Delete (delete last).

---

### PR #750 — section-2 evidence port
| Field | Value |
|-------|-------|
| Snapshot | `90879eeb` · +55 · files: fake-081 SQL + 2 tests |
| Semantic vs main | Migration intent **already on main as `082_revoke_public_execute_on_app_functions.sql`** (narrower, safer). Number **081 collides** with `081_attachment_legal_holds.sql`. |
| Features | (1) REVOKE PUBLIC EXECUTE — **Ignore** (present as 082). (2) item17 GUC inventory test — **Merge**. (3) item19 pool inventory test — **Merge**. |
| Decision | **SPLIT**: DROP migration path; **MERGE tests only** via `closeout/section2-evidence-tests-20261206`. |
| PR #750 final | **CLOSE** after test PR merges (Archive/Drop residual). |

### PR #734 — transaction-only signed RLS
| Field | Value |
|-------|-------|
| Snapshot | `ec6debae` · +552/-97 · based on `06e4646` |
| Semantic vs main | Adds real transaction-only verifier work **but** would **delete** main's `083_migration_ledger_portable_owner_and_create.sql` and other closeout files (diff shows deletions). Migration number **083 collides** with portable ledger 083. |
| Decision | **REPAIR required** — cannot merge as-is. Needs rebase onto current main, migration renumbered **084+**, no deletion of ledger 083. |
| PR #734 final | **HOLD / Human Review + Repair branch** — remains open until repaired. |

### PR #733 — Team2 Neon docs
| Decision | **Archive/DROP** if content superseded by later ops docs; else rebase. Behind many commits. Prefer close as docs-only stale unless author rebased. |

### PR #716 — acceptance HTTP startup bound
| Decision | **REPAIR** — rebase onto main; single test file; low risk after rebase. |

### PR #708 — unified 242 ledger rebind
| Decision | **DROP or Human Review** — dirty, large ledger churn against old base. Do not merge dirty JSON without reconciliation to tip. |

