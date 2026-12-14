<!-- Batch 007 — documentation only. Generated from git objects; no product change. -->
# Batch 007 — Where the branch is stronger, and where main is stronger

## A. Branch stronger or newer

Only one branch in this batch is genuinely fresher than main: **122** (`f485e75e`, 1 commit behind / 10 ahead, all ten patches unique, dated 2026-12-14 — the most recent work in the batch).

| Feature | Why the branch is ahead | Limit |
|---|---|---|
| F7-003 readiness resolver | main lacks the file entirely | single unit test only |
| F7-004 self-hosted gate wiring | 12 files on branch reference `OPSC_RELEASE_PROOF_MODE` vs 5 on main | depends on F7-003 |

No other branch was able to demonstrate a behavioural advantage over main.

## B. Main stronger (branch carries an older or weaker state)

| Feature | Branch | Measured gap |
|---|---|---|
| F7-002 ACL preserve mode | 121 | symbol in 5 main files vs 2 on branch; branch is 144 commits behind |
| F7-017 ledger reconciliation | 133 | branch CLOSED **77** vs main **234** (PARTIAL 29 vs 0) |
| F7-018 ledger rebind | 134 | branch CLOSED **95** vs main **234**; targets "post-827 main" which main has long passed |
| F7-019 ledger align | 135 | branch CLOSED **95** vs main **234** |
| F7-012 bootstrap separation | 128 | 1254 commits behind, -953 lines; the same files exist on main in a rewritten form |

## C. Not decidable from git objects

Branch **128** is the only row left at `UNVERIFIED`: its diff is real and unique (50 patch-unique commits), but main has rewritten the same files 1254 commits later, and no test was executed. Deciding "branch wins" or "main wins" here would require replaying its tests on a current-main base, which is outside a read-only harvest.

## D. Anti-claims

* No branch in this batch was shown to close a ledger item that main still holds open — main reports `CLOSED 234 / PARTIAL 0 / OPEN 0 / BLOCKED 8` of 242.
* No branch carries a product runtime capability that main lacks **and** that was proven by an executed end-to-end test in this batch.
