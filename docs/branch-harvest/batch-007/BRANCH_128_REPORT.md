<!-- Batch 007 — documentation only. Generated from git objects; no product change. -->
# Branch 128 — `fix/bootstrap-runtime-role-separation-2026-11-11`

## 1. Identity

| Field | Value |
|---|---|
| Branch | `fix/bootstrap-runtime-role-separation-2026-11-11` |
| Assigned SHA | `0f8f4fcd02eb7838f7189ee004e465befa064276` |
| Live SHA at inspection | `0f8f4fcd02eb7838f7189ee004e465befa064276` — **matches assignment** |
| Merge-base with main | `48ed78a82502` |
| Commits not on main | 52 |
| Ahead / behind main | 1254/52 |
| Diffstat vs main | 24 files, +630 / -953 |
| `git cherry` result | 50 patch-unique (`+`), 2 patch-equivalent already on main (`-`) |
| Focus area | Bootstrap / runtime role separation |
| Feature IDs | F7-012 |

## 2. Files changed

  - `24 files, +630/-953 (bootstrap-policy.js, server.js, bootstrap-security-policy.test.js and 21 further paths)`

## 3. Evidence (measured on `0f8f4fcd02eb`, compared against main `7124c7992e77`)

* 52 commits, 1254 commits behind main, +630/-953; sampled added lines 1/40 present on main; the touched files exist on main but were rewritten far beyond this branch — supersession not proven without replay.
* Content-presence probe: 1 of 40 sampled added lines were found verbatim in the main tree (`git grep -F` against the main commit).

## 4. Tests

No test executed for this branch in this batch. CI state on the branch head was not read (`UNVERIFIED`).

## 5. Classification

**UNVERIFIED**

## 6. Risk if merged as-is

High risk if treated as a feature source: -953 lines against a 1254-commit-newer main; bootstrap-policy.js on main is a different implementation.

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

* Diff: `git diff main...0f8f4fcd02eb7838f7189ee004e465befa064276`
* Patch equivalence: `git cherry main 0f8f4fcd02eb7838f7189ee004e465befa064276`
* Overlap analysis: `DUPLICATES_AND_OVERLAPS.md`
* Evidence rows: `EVIDENCE_INDEX.md`
