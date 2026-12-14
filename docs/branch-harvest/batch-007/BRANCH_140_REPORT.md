<!-- Batch 007 — documentation only. Generated from git objects; no product change. -->
# Branch 140 — `fix/closure-testing-evidence-20261211`

## 1. Identity

| Field | Value |
|---|---|
| Branch | `fix/closure-testing-evidence-20261211` |
| Assigned SHA | `f921c737082ae9cba366dad79e8f4363992ced45` |
| Live SHA at inspection | `f921c737082ae9cba366dad79e8f4363992ced45` — **matches assignment** |
| Merge-base with main | `ef5eec5f529a` |
| Commits not on main | 2 |
| Ahead / behind main | 158/2 |
| Diffstat vs main | 2 files, +102 / -33 |
| `git cherry` result | 2 patch-unique (`+`), 0 patch-equivalent already on main (`-`) |
| Focus area | Closure testing evidence |
| Feature IDs | F7-024 |

## 2. Files changed

  - `docs/baseline/closure/UNIFIED_CLOSURE_LEDGER_242.json`
  - `docs/baseline/closure/UNIFIED_CLOSURE_LEDGER_242.md`

## 3. Evidence (measured on `f921c737082a`, compared against main `7124c7992e77`)

* 2 commits, ledger-only; sampled added lines 35/40 on main; main CLOSED 234 supersedes the items closed here.
* Content-presence probe: 35 of 40 sampled added lines were found verbatim in the main tree (`git grep -F` against the main commit).

## 4. Tests

No test executed for this branch in this batch. CI state on the branch head was not read (`UNVERIFIED`).

## 5. Classification

**FULLY_ON_MAIN**

## 6. Risk if merged as-is

Ledger-only; superseded.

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

* Diff: `git diff main...f921c737082ae9cba366dad79e8f4363992ced45`
* Patch equivalence: `git cherry main f921c737082ae9cba366dad79e8f4363992ced45`
* Overlap analysis: `DUPLICATES_AND_OVERLAPS.md`
* Evidence rows: `EVIDENCE_INDEX.md`
