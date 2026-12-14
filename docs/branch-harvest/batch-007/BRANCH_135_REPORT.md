<!-- Batch 007 — documentation only. Generated from git objects; no product change. -->
# Branch 135 — `fix/closure-ledger-pointer-main-272ec40-20261210`

## 1. Identity

| Field | Value |
|---|---|
| Branch | `fix/closure-ledger-pointer-main-272ec40-20261210` |
| Assigned SHA | `fe0b2f2e890b52454bfa57d17653084829ad234a` |
| Live SHA at inspection | `fe0b2f2e890b52454bfa57d17653084829ad234a` — **matches assignment** |
| Merge-base with main | `272ec40dc95b` |
| Commits not on main | 2 |
| Ahead / behind main | 179/2 |
| Diffstat vs main | 2 files, +14 / -16 |
| `git cherry` result | 2 patch-unique (`+`), 0 patch-equivalent already on main (`-`) |
| Focus area | Closure ledger pointer to main 272ec40 |
| Feature IDs | F7-019 |

## 2. Files changed

  - `docs/baseline/closure/UNIFIED_CLOSURE_LEDGER_242.json`
  - `docs/baseline/closure/UNIFIED_CLOSURE_LEDGER_242.md`

## 3. Evidence (measured on `fe0b2f2e890b`, compared against main `7124c7992e77`)

* ledger counts CLOSED 95 / PARTIAL 11 / OPEN 64 / BLOCKED 72; `git diff 134 135` = 2 files, +14/-16; `git diff 133 135` = 20 files, +1228/-295.
* Content-presence probe: 1 of 9 sampled added lines were found verbatim in the main tree (`git grep -F` against the main commit).

## 4. Tests

No test executed for this branch in this batch. CI state on the branch head was not read (`UNVERIFIED`).

## 5. Classification

**DUPLICATE(134) / MAIN_STRONGER**

## 6. Risk if merged as-is

Duplicate of 134 and a ledger regression vs main.

## 7. Verdict

{
  "FULLY_ON_MAIN": "Nothing to harvest. The behaviour and its tests are already present on main; merging would either be a no-op or a regression of newer main content.",
  "PARTIALLY_ON_MAIN": "Part of the behaviour is on main; the residual delta must be re-derived against current main before it can be considered a candidate.",
  "MAIN_STRONGER": "The branch carries an older/weaker state of a capability that main has since advanced.",
  "BRANCH_UNIQUE_NOT_ON_MAIN": "A capability absent from main. Recorded as a candidate only — not promoted, not merged, not closed.",
  "DUPLICATE(135) / MAIN_STRONGER": "Same work as another branch in this batch, and weaker than main.",
  "DUPLICATE(134) / MAIN_STRONGER": "Same work as another branch in this batch, and weaker than main.",
  "UNVERIFIED": "Diff exists but supersession cannot be proven from git objects alone; no test was executed to decide it."
}[CLS[n].split(" / ")[0] if CLS[n].split(" / ")[0] in ("FULLY_ON_MAIN","PARTIALLY_ON_MAIN","MAIN_STRONGER","BRANCH_UNIQUE_NOT_ON_MAIN","UNVERIFIED") else CLS[n]]

## 8. References

* Diff: `git diff main...fe0b2f2e890b52454bfa57d17653084829ad234a`
* Patch equivalence: `git cherry main fe0b2f2e890b52454bfa57d17653084829ad234a`
* Overlap analysis: `DUPLICATES_AND_OVERLAPS.md`
* Evidence rows: `EVIDENCE_INDEX.md`
