<!-- Batch 007 — documentation only. Generated from git objects; no product change. -->
# Branch 129 — `fix/candidate-evidence-storage-and-env-restore-2026-11-19`

## 1. Identity

| Field | Value |
|---|---|
| Branch | `fix/candidate-evidence-storage-and-env-restore-2026-11-19` |
| Assigned SHA | `8db75f0951fd276bcf7448412aacf3cc9df118f1` |
| Live SHA at inspection | `8db75f0951fd276bcf7448412aacf3cc9df118f1` — **matches assignment** |
| Merge-base with main | `3f7def88214a` |
| Commits not on main | 3 |
| Ahead / behind main | 816/3 |
| Diffstat vs main | 3 files, +171 / -11 |
| `git cherry` result | 3 patch-unique (`+`), 0 patch-equivalent already on main (`-`) |
| Focus area | Candidate evidence storage + env restore |
| Feature IDs | F7-013 |

## 2. Files changed

  - `backend/src/candidate-evidence-storage.js (A)`
  - `backend/src/store.js`
  - `backend/test/candidate-evidence-storage.test.js (A)`

## 3. Evidence (measured on `8db75f0951fd`, compared against main `7124c7992e77`)

* `backend/src/candidate-evidence-storage.js` NOT on main; sampled added lines 3/40 on main; test executed on branch checkout FAILS 0/2 (AssertionError `expected true actual false`; TypeError in cleanup test).
* Content-presence probe: 3 of 40 sampled added lines were found verbatim in the main tree (`git grep -F` against the main commit).

## 4. Tests

`node --test backend/test/candidate-evidence-storage.test.js` => # tests 2 / # pass 0 / # fail 2

## 5. Classification

**BRANCH_UNIQUE_NOT_ON_MAIN**

## 6. Risk if merged as-is

Unique feature with FAILING tests on its own head (0/2). Not promotable until the assertion is repaired and rerun.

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

* Diff: `git diff main...8db75f0951fd276bcf7448412aacf3cc9df118f1`
* Patch equivalence: `git cherry main 8db75f0951fd276bcf7448412aacf3cc9df118f1`
* Overlap analysis: `DUPLICATES_AND_OVERLAPS.md`
* Evidence rows: `EVIDENCE_INDEX.md`
